-- Parent access credentials and notification batches: hashed, expiring, rate-limited codes; wallet-charged sends that
-- are idempotent, refundable and retryable; access codes never stored in message bodies. Rolls back.
begin;

do $t$
declare
  f text; t text; i int; c text; c2 text; j jsonb;
  v_org uuid; v_grp uuid; v_admin uuid; v_term uuid; v_auth uuid; v_l1 uuid; v_l2 uuid; v_p1 uuid; v_p2 uuid;
  v_run uuid; v_rep uuid; v_pub uuid; v_batch uuid; v_cbatch uuid; v_msg uuid; v_msg2 uuid; v_item record;
  n0 int; n1 int; n2 int; v_bal numeric; v_bal2 numeric; v_link text := 'https://results.eduxellence.org/access';
begin
  foreach f in array array[
    'public.parent_new_code()', 'public.parent_issue_code(uuid,integer,text,uuid)', 'public.parent_verify_login(text,text,text)',
    'public.parent_request_replacement(text,text)', 'public.rw_notification_body(text,text,text,text,text)', 'public.rw_notification_segments(text)',
    'public.rw_prepare_batch(uuid,text,uuid)', 'public.rw_sync_batch(uuid)', 'public.rw_dispatch_items(uuid,uuid,numeric,text)',
    'public.rw_notification_estimate(uuid,text,uuid,numeric,text)', 'public.rw_send_notifications(uuid,text,uuid,numeric,text)',
    'public.rw_retry_notifications(uuid,uuid,numeric,text)'] loop
    assert not has_function_privilege('anon', f, 'execute'), f || ' must not be executable by anon';
    assert not has_function_privilege('authenticated', f, 'execute'), f || ' must not be executable by signed-in users';
    assert has_function_privilege('service_role', f, 'execute'), f || ' must be executable by the server';
  end loop;
  assert has_function_privilege('authenticated', 'public.rw_notification_report(uuid)', 'execute'), 'the delivery report is callable by signed-in users (checks inside)';
  assert not has_function_privilege('anon', 'public.rw_notification_report(uuid)', 'execute'), 'the delivery report is not callable by anon';
  foreach t in array array['parent_access_codes', 'parent_auth_attempts', 'parent_code_outbox'] loop
    assert (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass), 'row security is OFF on ' || t;
    assert not has_table_privilege('authenticated', 'public.' || t, 'select'), t || ' must not be readable by signed-in users';
    assert not has_table_privilege('anon', 'public.' || t, 'select'), t || ' must not be readable by anon';
  end loop;
  foreach t in array array['result_notification_batches', 'result_notification_items'] loop
    assert (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass), 'row security is OFF on ' || t;
    assert has_table_privilege('authenticated', 'public.' || t, 'select'), t || ' must be readable through row security';
    assert not has_table_privilege('authenticated', 'public.' || t, 'insert') and not has_table_privilege('authenticated', 'public.' || t, 'update')
       and not has_table_privilege('authenticated', 'public.' || t, 'delete'), t || ' must be read-only for signed-in users';
  end loop;

  for i in 1..50 loop
    c := public.parent_new_code();
    assert c ~ '^[A-HJ-NP-Z2-9]{8}$', 'access code format: ' || c;
  end loop;
  assert (select count(distinct public.parent_new_code()) from generate_series(1, 200)) = 200, 'codes must not repeat';
  assert public.rw_notification_segments('short message') = 1, 'a short message is one segment';
  assert public.rw_notification_segments(repeat('a', 200)) = 2, 'a 200-character message is two segments';

  select g.organization_id, g.id into v_org, v_grp
    from public.groups g join public.organizations o on o.id = g.organization_id and o.type::text = 'school' and o.current_term_id is not null
   where (select count(*) from public.learners l where l.group_id = g.id and l.is_active = true) >= 2
     and exists (select 1 from public.users a where a.organization_id = g.organization_id and a.role::text = 'admin')
   limit 1;
  if v_org is null then raise notice 'SKIPPED fixture tests: no school class with two active learners and an administrator'; return; end if;
  select id into v_admin from public.users where organization_id = v_org and role::text = 'admin' limit 1;
  select l.id into v_l1 from public.learners l where l.group_id = v_grp and l.is_active = true order by l.id limit 1;
  select l.id into v_l2 from public.learners l where l.group_id = v_grp and l.is_active = true order by l.id offset 1 limit 1;
  select id into v_auth from auth.users limit 1;
  select current_term_id into v_term from public.organizations where id = v_org;

  insert into public.parent_accounts (full_name, email, phone, auth_user_id, access_code_active)
    values ('Test Parent One', 'test.parent.one@example.com', '08031234567', v_auth, true) returning id into v_p1;
  insert into public.parent_accounts (full_name, email, phone, auth_user_id, access_code_active)
    values ('Test Parent Two', 'test.parent.two@example.com', null, v_auth, true) returning id into v_p2;
  insert into public.parent_learner_links (parent_id, learner_id) values (v_p1, v_l1), (v_p2, v_l2);

  -- credentials
  c := public.parent_issue_code(v_p1, 30, 'publication', v_admin);
  assert c ~ '^[A-HJ-NP-Z2-9]{8}$', 'an issued code has the right format';
  assert (select code_hash from public.parent_access_codes where parent_id = v_p1 and revoked_at is null) like '$2%', 'the code is stored as a bcrypt hash';
  assert not exists (select 1 from public.parent_access_codes where code_hash = c), 'the plain code is never stored';
  assert (select (public.parent_verify_login('08031234567', c, '10.0.0.1'))->>'ok') = 'true', 'a parent can sign in with phone and code';
  assert (select (public.parent_verify_login('+2348031234567', lower(c), '10.0.0.1'))->>'ok') = 'true', 'phone formats and code case are forgiving';
  assert (select (public.parent_verify_login('Test.Parent.One@example.com', c, '10.0.0.1'))->>'ok') = 'true', 'a parent can sign in with email and code';
  assert (public.parent_verify_login('08031234567', c, '10.0.0.1'))->>'organization_id' = v_org::text, 'the school is returned with the login';
  assert (public.parent_verify_login('08039999999', c, '10.0.0.2'))->>'ok' = 'false', 'the code alone is not enough: the identifier must match';
  assert (public.parent_verify_login('08031234567', 'WRONGCOD', '10.0.0.3'))->>'error' = 'invalid', 'a wrong code is refused with a generic error';
  delete from public.parent_auth_attempts;
  for i in 1..5 loop perform public.parent_verify_login('08031234567', 'BADBADBA', '10.0.0.4'); end loop;
  assert (public.parent_verify_login('08031234567', c, '10.0.0.4'))->>'error' = 'locked', 'five failures lock the identifier, even for the right code';
  delete from public.parent_auth_attempts;
  update public.parent_access_codes set expires_at = now() - interval '1 minute' where parent_id = v_p1 and revoked_at is null;
  assert (public.parent_verify_login('08031234567', c, null))->>'ok' = 'false', 'an expired code is refused';
  c2 := public.parent_issue_code(v_p1, 30, 'replacement', v_admin);
  assert (public.parent_verify_login('08031234567', c, null))->>'ok' = 'false', 'issuing a new code revokes the old one';
  assert (public.parent_verify_login('08031234567', c2, null))->>'ok' = 'true', 'the new code works';
  update public.parent_accounts set access_code_active = false where id = v_p1;
  assert (public.parent_verify_login('08031234567', c2, null))->>'ok' = 'false', 'a disabled portal account cannot sign in';
  update public.parent_accounts set access_code_active = true where id = v_p1;
  delete from public.parent_auth_attempts;
  for i in 1..3 loop
    j := public.parent_request_replacement('08031234567', '10.0.0.5');
    assert (j->>'ok')::boolean and jsonb_array_length(j->'candidates') >= 1, 'a replacement request finds the parent';
  end loop;
  assert (public.parent_request_replacement('08031234567', '10.0.0.5'))->>'error' = 'limited', 'replacement requests are limited to three a day';

  -- notifications
  alter table public.reports disable trigger trg_report_entitlement;
  insert into public.result_runs (organization_id, group_id, term_id, state) values (v_org, v_grp, v_term, 'published') returning id into v_run;
  insert into public.reports (organization_id, group_id, term_id, type, status, report_status, created_by, report_data, run_id, version_no, content_hash)
    values (v_org, v_grp, v_term, 'broadsheet', 'ready', 'published', v_admin,
            '{"term_name":"First Term","session_name":"2026/2027","learners":[]}', v_run, 1, 'h') returning id into v_rep;
  insert into public.result_publications (organization_id, run_id, report_id, version_no, published_by, student_count, change_summary)
    values (v_org, v_run, v_rep, 1, v_admin, 2, jsonb_build_object('material', true, 'changed_learner_ids', jsonb_build_array(v_l1::text))) returning id into v_pub;
  insert into public.published_learner_results (organization_id, publication_id, run_id, learner_id, group_id, term_id, data)
    values (v_org, v_pub, v_run, v_l1, v_grp, v_term, '{}'::jsonb), (v_org, v_pub, v_run, v_l2, v_grp, v_term, '{}'::jsonb);
  insert into public.wallets (organization_id, currency, balance, sms_provider, whatsapp_provider)
    values (v_org, 'NGN', 5000, 'termii', 'meta_whatsapp') on conflict (organization_id, currency) do update set balance = 5000;

  j := public.rw_notification_estimate(v_pub, 'published', v_admin, 1500, v_link);
  assert (j->>'recipients')::int >= 1 and (j->>'estimated_cost_ngn')::numeric > 0 and (j->>'sufficient')::boolean, 'the estimate counts recipients and cost: ' || j::text;

  j := public.rw_send_notifications(v_pub, 'published', v_admin, 1500, v_link);
  assert (j->>'ok')::boolean, 'send: ' || j::text;
  v_batch := (j->>'batch_id')::uuid;
  select * into v_item from public.result_notification_items where batch_id = v_batch and parent_id = v_p1;
  assert v_item.status = 'queued' and v_item.message_id is not null, 'a parent with a phone is queued';
  assert (select status from public.result_notification_items where batch_id = v_batch and parent_id = v_p2) = 'skipped'
     and (select reason from public.result_notification_items where batch_id = v_batch and parent_id = v_p2) = 'no_phone', 'a parent without a phone is skipped and reported';
  v_msg := v_item.message_id;
  assert (select body from public.messages where id = v_msg) like '%{access_code}%', 'the stored message holds a placeholder, not the code';
  assert exists (select 1 from public.parent_code_outbox where message_id = v_msg), 'the code waits in the outbox';
  assert position((select code from public.parent_code_outbox where message_id = v_msg) in (select body from public.messages where id = v_msg)) = 0, 'the code is not in the message body';
  assert (select balance from public.wallets where organization_id = v_org and currency = 'NGN')
       = 5000 - (select sum(charge_amount) from public.messages where id in (select message_id from public.result_notification_items where batch_id = v_batch and message_id is not null)),
       'the wallet is charged exactly the message charges';
  c := (select code from public.parent_code_outbox where message_id = v_msg);
  delete from public.parent_auth_attempts;
  assert (public.parent_verify_login('08031234567', c, null))->>'ok' = 'true', 'the code in the outbox signs the parent in';

  select count(*) into n0 from public.messages where idempotency_key like 'rw:' || v_pub || '%';
  j := public.rw_send_notifications(v_pub, 'published', v_admin, 1500, v_link);
  select count(*) into n1 from public.messages where idempotency_key like 'rw:' || v_pub || '%';
  assert n0 = n1 and n0 > 0, 'sending twice never duplicates a message';
  assert (select count(*) from public.parent_code_outbox where message_id = v_msg) = 1, 'sending twice does not reissue the code';

  perform public.finalize_message(v_msg, 'submitted', 'twilio', 'SM_TEST', null, '{}'::jsonb, 'submitted', null);
  assert not exists (select 1 from public.parent_code_outbox where message_id = v_msg), 'the code is deleted once the provider accepts the message';
  perform public.rw_sync_batch(v_batch);
  assert (select status from public.result_notification_items where batch_id = v_batch and parent_id = v_p1) = 'sent', 'the item shows sent only after the provider accepted it';

  select balance into v_bal from public.wallets where organization_id = v_org and currency = 'NGN';
  perform public.finalize_message(v_msg, 'failed', 'twilio', null, 'Twilio 30005: unknown destination', '{}'::jsonb, 'failed', null);
  select balance into v_bal2 from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_bal2 = v_bal + (select charge_amount from public.messages where id = v_msg), 'a failed message is refunded';
  perform public.rw_sync_batch(v_batch);
  assert (select status from public.result_notification_items where batch_id = v_batch and parent_id = v_p1) = 'failed', 'a failed message shows as failed';
  assert (select status from public.result_notification_batches where id = v_batch) in ('partial', 'processing', 'failed'), 'the batch reflects the failure';

  select count(*) into n1 from public.messages where idempotency_key like 'rw:' || v_pub || '%';
  j := public.rw_retry_notifications(v_batch, v_admin, 1500, v_link);
  assert (j->>'retried')::int >= 1, 'the failed message is retried';
  select count(*) into n2 from public.messages where idempotency_key like 'rw:' || v_pub || '%';
  assert n2 = n1 + (j->>'retried')::int, 'only failed items are re-sent';
  select * into v_item from public.result_notification_items where batch_id = v_batch and parent_id = v_p1;
  assert v_item.status = 'queued' and v_item.attempts = 2 and v_item.message_id <> v_msg, 'the retry is a new message';
  v_msg2 := v_item.message_id;
  c2 := (select code from public.parent_code_outbox where message_id = v_msg2);
  assert c2 is not null and c2 <> c, 'the retry carries a fresh code';
  delete from public.parent_auth_attempts;
  assert (public.parent_verify_login('08031234567', c, null))->>'ok' = 'false', 'the old code stopped working';
  assert (public.parent_verify_login('08031234567', c2, null))->>'ok' = 'true', 'the new code works';

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  j := public.rw_notification_report(v_batch);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  assert (j->>'charged_ngn')::numeric > 0 and (j->>'refunded_ngn')::numeric > 0, 'the report shows charges and refunds: ' || j::text;
  assert (j->>'net_ngn')::numeric = (j->>'charged_ngn')::numeric - (j->>'refunded_ngn')::numeric, 'the report reconciles charges and refunds';

  -- correction notices and insufficient funds
  update public.wallets set balance = 0 where organization_id = v_org and currency = 'NGN';
  j := public.rw_send_notifications(v_pub, 'corrected', v_admin, 1500, v_link);
  assert not (j->>'ok')::boolean and j->>'error' = 'insufficient_balance', 'an empty wallet pauses the batch: ' || j::text;
  v_cbatch := (j->>'batch_id')::uuid;
  assert (select status from public.result_notification_batches where id = v_cbatch) = 'pending_funds', 'the batch waits for funds';
  assert exists (select 1 from public.notifications where organization_id = v_org and type = 'notification_funds' and user_id = v_admin), 'the administrator is told to top up';
  assert exists (select 1 from public.result_notification_items where batch_id = v_cbatch and parent_id = v_p1), 'the parent of a changed student is included';
  assert not exists (select 1 from public.result_notification_items where batch_id = v_cbatch and parent_id = v_p2), 'parents of unchanged students are not told';
  update public.wallets set balance = 5000 where organization_id = v_org and currency = 'NGN';
  j := public.rw_send_notifications(v_pub, 'corrected', v_admin, 1500, v_link);
  assert (j->>'ok')::boolean, 'after a top-up the correction notice is sent: ' || j::text;
  select * into v_item from public.result_notification_items where batch_id = v_cbatch and parent_id = v_p1;
  assert v_item.status = 'queued', 'the correction notice is queued';
  assert (select body from public.messages where id = v_item.message_id) like '%has been updated%', 'the notice says the result was updated';
  assert (select body from public.messages where id = v_item.message_id) not like '%{access_code}%', 'a correction notice carries no code';
  assert not exists (select 1 from public.parent_code_outbox where message_id = v_item.message_id), 'a correction notice has no outbox code';
end
$t$;

select 'ALL PARENT ACCESS AND NOTIFICATION TESTS PASSED' as result;
rollback;
