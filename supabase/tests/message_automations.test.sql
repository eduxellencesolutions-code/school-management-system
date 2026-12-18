-- Automatic messages: event claiming, de-duplication, delays, stale reclaim, privileges. Rolls back.
begin;

do $t$
declare
  v_org uuid; v_a uuid; v_b uuid; v_c uuid; n int; st text;
begin
  select id into v_org from public.organizations where name = '__SCHOOL_BILLING_TEST__';
  assert v_org is not null, 'test organization __SCHOOL_BILLING_TEST__ missing';

  insert into public.message_automation_events (organization_id, trigger_type, dedupe_key, payload)
    values (v_org, 'absence', 'test:a', '{}') returning id into v_a;
  insert into public.message_automation_events (organization_id, trigger_type, dedupe_key, payload, run_after)
    values (v_org, 'absence', 'test:b', '{}', now() + interval '1 hour') returning id into v_b;
  insert into public.message_automation_events (organization_id, trigger_type, dedupe_key, payload)
    values (v_org, 'fee_reminder', 'test:c', '{}') returning id into v_c;

  begin
    insert into public.message_automation_events (organization_id, trigger_type, dedupe_key, payload) values (v_org, 'absence', 'test:a', '{}');
    assert false, 'duplicate event should be rejected';
  exception when unique_violation then null;
  end;

  select count(*) into n from public.claim_automation_events(10, v_org);
  assert n = 2, 'only events that are due are claimed';
  select status into st from public.message_automation_events where id = v_a;
  assert st = 'processing', 'claimed event is marked processing';
  select status into st from public.message_automation_events where id = v_b;
  assert st = 'pending', 'delayed event is left alone';

  select count(*) into n from public.claim_automation_events(10, v_org);
  assert n = 0, 'nothing is claimed twice';

  update public.message_automation_events set processed_at = now() - interval '1 hour' where id = v_a;
  select count(*) into n from public.claim_automation_events(10, v_org);
  assert n = 1, 'a stuck event is picked up again';

  assert public.enqueue_fee_reminder_events(current_date) >= 0, 'fee scan runs';

  assert not has_function_privilege('authenticated', 'public.claim_automation_events(integer,uuid)', 'execute'), 'users cannot claim events';
  assert not has_function_privilege('authenticated', 'public.enqueue_fee_reminder_events(date)', 'execute'), 'users cannot enqueue fee events';
  assert not has_table_privilege('authenticated', 'public.message_automation_events', 'select'), 'users cannot read events directly';
  assert has_function_privilege('service_role', 'public.claim_automation_events(integer,uuid)', 'execute'), 'service role can claim';

  assert exists (select 1 from pg_trigger where tgname = 'trg_report_published_event' and not tgisinternal), 'report trigger installed';
  assert exists (select 1 from pg_trigger where tgname = 'trg_attendance_absence_event' and not tgisinternal), 'attendance trigger installed';

  raise notice 'ALL MESSAGE AUTOMATION TESTS PASSED';
end
$t$;

rollback;
