-- Replacement access code: charged to the school, placeholder in the body, code in the outbox, one per hour, no code
-- issued when the school cannot pay. Rolls back.
begin;

do $t$
declare
  v_org uuid; v_grp uuid; v_l1 uuid; v_auth uuid; v_p1 uuid; v_p2 uuid; v_p3 uuid; j jsonb; v_msg uuid; c text; v_link text := 'https://results.eduxellence.org/access';
begin
  assert not has_function_privilege('anon', 'public.parent_send_replacement(uuid,numeric,text)', 'execute'), 'not for anon';
  assert not has_function_privilege('authenticated', 'public.parent_send_replacement(uuid,numeric,text)', 'execute'), 'not for signed-in users';
  assert has_function_privilege('service_role', 'public.parent_send_replacement(uuid,numeric,text)', 'execute'), 'for the server';

  select g.organization_id, g.id into v_org, v_grp
    from public.groups g join public.organizations o on o.id = g.organization_id and o.type::text = 'school'
   where (select count(*) from public.learners l where l.group_id = g.id and l.is_active = true) >= 1
     and exists (select 1 from public.users a where a.organization_id = g.organization_id and a.role::text = 'admin')
   limit 1;
  if v_org is null then raise notice 'SKIPPED: no school class with a learner and an administrator'; return; end if;
  select l.id into v_l1 from public.learners l where l.group_id = v_grp and l.is_active = true order by l.id limit 1;
  select id into v_auth from auth.users limit 1;

  insert into public.parent_accounts (full_name, email, phone, auth_user_id, access_code_active) values ('Replace One', 'replace.one@example.com', '08035550001', v_auth, true) returning id into v_p1;
  insert into public.parent_accounts (full_name, email, phone, auth_user_id, access_code_active) values ('Replace Two', 'replace.two@example.com', null, v_auth, true) returning id into v_p2;
  insert into public.parent_accounts (full_name, email, phone, auth_user_id, access_code_active) values ('Replace Three', 'replace.three@example.com', '08035550003', v_auth, true) returning id into v_p3;
  insert into public.parent_learner_links (parent_id, learner_id) values (v_p1, v_l1), (v_p2, v_l1), (v_p3, v_l1);
  insert into public.wallets (organization_id, currency, balance, sms_provider, whatsapp_provider)
    values (v_org, 'NGN', 5000, 'termii', 'meta_whatsapp') on conflict (organization_id, currency) do update set balance = 5000;

  j := public.parent_send_replacement(v_p1, 1500, v_link);
  assert (j->>'ok')::boolean, 'replacement sent: ' || j::text;
  select m.id into v_msg from public.messages m where m.organization_id = v_org and m.idempotency_key like 'rw:replace:' || v_p1 || ':%';
  assert v_msg is not null, 'a message was queued';
  assert (select body from public.messages where id = v_msg) like '%{access_code}%', 'the body holds a placeholder';
  c := (select code from public.parent_code_outbox where message_id = v_msg);
  assert c ~ '^[A-HJ-NP-Z2-9]{8}$', 'the code waits in the outbox';
  assert position(c in (select body from public.messages where id = v_msg)) = 0, 'the code is not in the body';
  assert (select charge_amount from public.messages where id = v_msg) > 0, 'the school is charged';
  delete from public.parent_auth_attempts;
  assert (public.parent_verify_login('08035550001', c, null))->>'ok' = 'true', 'the replacement code signs the parent in';

  j := public.parent_send_replacement(v_p1, 1500, v_link);
  assert (j->>'ok')::boolean, 'repeat within the hour is accepted';
  assert (select count(*) from public.messages where organization_id = v_org and idempotency_key like 'rw:replace:' || v_p1 || ':%') = 1, 'no second message within the hour';
  assert (select code from public.parent_code_outbox where message_id = v_msg) = c, 'the code is not reissued within the hour';
  perform public.finalize_message(v_msg, 'submitted', 'eudor', 'REQ1', null, '{}'::jsonb, 'submitted', null);
  assert not exists (select 1 from public.parent_code_outbox where message_id = v_msg), 'the code is deleted once the provider accepts';

  assert (public.parent_send_replacement(v_p2, 1500, v_link))->>'error' = 'not_eligible', 'a parent without a phone gets nothing';
  update public.wallets set balance = 0 where organization_id = v_org and currency = 'NGN';
  j := public.parent_send_replacement(v_p3, 1500, v_link);
  assert not (j->>'ok')::boolean and j->>'error' = 'insufficient_balance', 'no funds, no message: ' || j::text;
  assert not exists (select 1 from public.parent_access_codes where parent_id = v_p3), 'no code is issued when the message cannot be sent';
end
$t$;

select 'ALL REPLACEMENT CODE TESTS PASSED' as result;
rollback;
