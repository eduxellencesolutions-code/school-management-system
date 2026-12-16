-- Recipient lookup: service-role only, respects contact and class filters. Rolls back.
begin;

do $t$
declare
  v_org uuid; v_c1 uuid; v_c2 uuid; n int; r record;
begin
  select id into v_org from public.organizations where name = '__SCHOOL_BILLING_TEST__';
  assert v_org is not null, 'test organization __SCHOOL_BILLING_TEST__ missing';

  insert into public.contacts (organization_id, contact_type, first_name, display_name, phone_e164, source, tags)
    values (v_org, 'guardian', 'Ada', 'Mrs Ada Test', '+14155550111', 'test', '{}') returning id into v_c1;
  insert into public.contacts (organization_id, contact_type, first_name, display_name, phone_e164, source, tags)
    values (v_org, 'guardian', 'Bo', 'Mr Bo Test', '+14155550112', 'test', '{}') returning id into v_c2;

  select count(*) into n from public.message_recipients(v_org, array[v_c1, v_c2]);
  assert n = 2, 'both contacts returned';

  select count(*) into n from public.message_recipients(v_org, array[v_c1]);
  assert n = 1, 'contact filter works';

  select * into r from public.message_recipients(v_org, array[v_c1]);
  assert r.learners = '[]'::jsonb, 'contact with no linked learner has an empty learner list';

  select count(*) into n from public.message_recipients(v_org, array[v_c1, v_c2], array[gen_random_uuid()]);
  assert n = 0, 'class filter excludes contacts with no learner in that class';

  update public.contacts set is_active = false where id = v_c2;
  select count(*) into n from public.message_recipients(v_org, array[v_c1, v_c2]);
  assert n = 1, 'inactive contacts are excluded';

  select count(*) into n from public.group_recipient_counts(v_org);
  assert n >= 0, 'counts run';

  assert not has_function_privilege('authenticated', 'public.message_recipients(uuid,uuid[],uuid[],integer)', 'execute'), 'signed-in users cannot call recipients';
  assert not has_function_privilege('anon', 'public.message_recipients(uuid,uuid[],uuid[],integer)', 'execute'), 'anon cannot call recipients';
  assert not has_function_privilege('authenticated', 'public.group_recipient_counts(uuid)', 'execute'), 'signed-in users cannot call counts';
  assert has_function_privilege('service_role', 'public.message_recipients(uuid,uuid[],uuid[],integer)', 'execute'), 'service role can call recipients';

  raise notice 'ALL MESSAGE RECIPIENT TESTS PASSED';
end
$t$;

rollback;
