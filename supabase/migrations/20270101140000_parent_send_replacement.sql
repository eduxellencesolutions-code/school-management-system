-- Replacement access code for a parent, sent by SMS to the phone the school has on file and charged to the school wallet.
-- Service-role only. Same placeholder/outbox design as result notices: the code is never stored in the message body.
begin;

create or replace function public.parent_send_replacement(p_parent uuid, p_fx numeric, p_link text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_org uuid; v_actor uuid; v_phone text; v_contact uuid; v_active boolean; v_school text; v_days int; v_body text; v_segs int; v_stype text;
  v_key text; v_existing uuid; v_res jsonb; v_msg uuid; v_code text;
begin
  if p_fx is null or p_fx <= 0 then return jsonb_build_object('ok', false, 'error', 'fx_unavailable'); end if;
  select public.normalize_phone_e164(pa.phone) into v_phone from public.parent_accounts pa
   where pa.id = p_parent and coalesce(pa.access_code_active, false) and pa.auth_user_id is not null;
  select l.organization_id into v_org from public.parent_learner_links pll join public.learners l on l.id = pll.learner_id
   where pll.parent_id = p_parent limit 1;
  if v_phone is null or v_org is null then return jsonb_build_object('ok', false, 'error', 'not_eligible'); end if;
  select u.id into v_actor from public.users u where u.organization_id = v_org and u.role::text = 'admin' order by u.id limit 1;
  if v_actor is null then return jsonb_build_object('ok', false, 'error', 'no_admin'); end if;

  select coalesce(o.school_name, o.name) into v_school from public.organizations o where o.id = v_org;
  v_days := coalesce((select s.code_expiry_days from public.result_workflow_settings s where s.organization_id = v_org), 30);
  v_body := format('Your %s parent portal access code is: {access_code}. It is valid for %s days. Do not share it. Sign in at %s',
                   coalesce(v_school, 'school'), v_days, p_link);
  v_segs := public.rw_notification_segments(v_body);
  v_stype := case when v_body ~ '[^\x01-\x7F]' then 'unicode' else 'standard' end;

  select id, is_active into v_contact, v_active from public.contacts where organization_id = v_org and phone_e164 = v_phone;
  if v_contact is null then
    insert into public.contacts (organization_id, contact_type, first_name, display_name, phone_e164, source, is_active, created_by)
    select v_org, 'parent', split_part(pa.full_name, ' ', 1), pa.full_name, v_phone, 'results_portal', true, v_actor
      from public.parent_accounts pa where pa.id = p_parent
    on conflict (organization_id, phone_e164) do nothing;
    select id, is_active into v_contact, v_active from public.contacts where organization_id = v_org and phone_e164 = v_phone;
  end if;
  if v_contact is null or not coalesce(v_active, false) then return jsonb_build_object('ok', false, 'error', 'contact_inactive'); end if;

  v_key := 'rw:replace:' || p_parent || ':' || to_char(date_trunc('hour', now() at time zone 'utc'), 'YYYYMMDDHH24');
  select id into v_existing from public.messages where organization_id = v_org and idempotency_key = v_key;
  v_res := public.queue_message(v_org, v_actor, 'sms', v_contact, v_body, 'academic', v_stype, v_segs, v_key, p_fx, 'access_code_replacement');
  if coalesce((v_res->>'ok')::boolean, false) then
    if v_existing is null then
      v_msg := (v_res->>'message_id')::uuid;
      v_code := public.parent_issue_code(p_parent, null, 'replacement', v_actor);
      insert into public.parent_code_outbox (message_id, parent_id, code) values (v_msg, p_parent, v_code) on conflict (message_id) do nothing;
    end if;
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('ok', false, 'error', coalesce(v_res->>'error', 'error'));
end $$;

revoke all on function public.parent_send_replacement(uuid, numeric, text) from public, anon, authenticated;
grant execute on function public.parent_send_replacement(uuid, numeric, text) to service_role;

commit;
