-- Reminder schedule: right stage at the right time, once only, no noise, no stale reminders. Rolls back.
begin;

create function pg_temp.stage_for(p_org uuid, p_addon text) returns text language plpgsql as $f$
declare v_exp timestamptz; v_stage text;
begin
  perform public.claim_addon_reminders(1000);
  select expires_at into v_exp from public.organization_addons where organization_id = p_org and addon_key = p_addon;
  select stage into v_stage from public.addon_reminders where organization_id = p_org and addon_key = p_addon and expires_at = v_exp;
  return v_stage;
end $f$;

do $t$
declare a uuid; v_id uuid; v_attempts int; v_status text; v_n int;
begin
  insert into public.organizations (name, type, subscription_plan, subscription_status, created_at, updated_at)
    values ('__ADDON_REMIND_TEST__', 'school', 'free', 'active', now(), now()) returning id into a;
  insert into public.organization_addons (organization_id, addon_key, billing_period, starts_at, expires_at)
    values (a, 'white_label', 'annual', now() - interval '345 days', now() + interval '20 days');

  assert pg_temp.stage_for(a, 'white_label') = 'pre_30', 'R1: 20 days out gets the 30-day reminder';

  select id, attempts into v_id, v_attempts from public.addon_reminders where organization_id = a and addon_key = 'white_label';
  perform public.claim_addon_reminders(1000);
  select count(*) into v_n from public.addon_reminders where organization_id = a;
  assert v_n = 1 and (select attempts from public.addon_reminders where id = v_id) = v_attempts, 'R2: a second run does not claim it again';

  perform public.mark_addon_reminder(v_id, true);
  assert (select status from public.addon_reminders where id = v_id) = 'sent', 'R3: marked as sent';
  assert exists (select 1 from public.addon_events where organization_id = a and event_type = 'reminder_sent'), 'R3: logged in the audit trail';
  perform public.claim_addon_reminders(1000);
  assert (select count(*) from public.addon_reminders where organization_id = a) = 1, 'R3: sent reminders are never repeated';

  update public.organization_addons set expires_at = now() + interval '5 days' where organization_id = a and addon_key = 'white_label';
  assert pg_temp.stage_for(a, 'white_label') = 'pre_7', 'R4: 5 days out gets only the 7-day reminder, not the earlier ones';

  update public.organization_addons set expires_at = now() - interval '10 days' where organization_id = a and addon_key = 'white_label';
  assert pg_temp.stage_for(a, 'white_label') = 'expired', 'R5: after expiry, the expired notice';

  update public.organization_addons set expires_at = now() - interval '20 days' where organization_id = a and addon_key = 'white_label';
  assert pg_temp.stage_for(a, 'white_label') = 'grace_mid', 'R6: mid-grace reminder';

  update public.organization_addons set expires_at = now() - interval '28 days' where organization_id = a and addon_key = 'white_label';
  assert pg_temp.stage_for(a, 'white_label') = 'grace_final', 'R7: last warning 3 days before grace ends';

  update public.organization_addons set expires_at = now() - interval '31 days' where organization_id = a and addon_key = 'white_label';
  assert pg_temp.stage_for(a, 'white_label') is null, 'R8: nothing after grace has ended';

  update public.organization_addons set expires_at = now() + interval '100 days' where organization_id = a and addon_key = 'white_label';
  insert into public.organization_addons (organization_id, addon_key, billing_period, starts_at, expires_at)
    values (a, 'custom_domain', 'annual', now() - interval '360 days', now() + interval '5 days');
  assert pg_temp.stage_for(a, 'custom_domain') is null, 'R9: no custom-domain reminder while white-label already covers it';

  -- a failed send is retried only after 30 minutes, at most 3 times in all
  update public.organization_addons set expires_at = now() + interval '21 days' where organization_id = a and addon_key = 'white_label';
  assert pg_temp.stage_for(a, 'white_label') = 'pre_30', 'R10: new period starts a fresh reminder schedule';
  select id into v_id from public.addon_reminders where organization_id = a and addon_key = 'white_label' and stage = 'pre_30'
     and expires_at = (select expires_at from public.organization_addons where organization_id = a and addon_key = 'white_label');
  perform public.mark_addon_reminder(v_id, false, 'mail server down');
  perform public.claim_addon_reminders(1000);
  assert (select attempts from public.addon_reminders where id = v_id) = 1, 'R10: no instant retry';
  update public.addon_reminders set claimed_at = now() - interval '1 hour' where id = v_id;
  perform public.claim_addon_reminders(1000);
  assert (select attempts from public.addon_reminders where id = v_id) = 2, 'R10: retried after 30 minutes';
end
$t$;

select 'ALL ADD-ON REMINDER TESTS PASSED' as result;
rollback;
