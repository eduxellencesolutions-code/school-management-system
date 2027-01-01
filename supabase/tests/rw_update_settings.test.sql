-- Only an administrator can change the workflow settings; values are validated; the change is audited. Rolls back.
begin;

do $t$
declare
  v_org uuid; v_admin uuid; v_teacher uuid; r jsonb; v_before int; v_failed boolean;
begin
  assert not has_function_privilege('anon', 'public.rw_update_settings(integer,boolean)', 'execute'), 'not for anon';
  assert has_function_privilege('authenticated', 'public.rw_update_settings(integer,boolean)', 'execute'), 'callable by signed-in users (checks inside)';

  select o.id into v_org from public.organizations o
   where o.type::text = 'school'
     and exists (select 1 from public.users a where a.organization_id = o.id and a.role::text = 'admin')
     and exists (select 1 from public.users a where a.organization_id = o.id and a.role::text not in ('admin', 'school_admin', 'principal'))
   limit 1;
  if v_org is null then raise notice 'SKIPPED: no school with an administrator and a non-administrator'; return; end if;
  select id into v_admin from public.users where organization_id = v_org and role::text = 'admin' limit 1;
  select id into v_teacher from public.users where organization_id = v_org and role::text not in ('admin', 'school_admin', 'principal') limit 1;

  insert into public.result_workflow_settings (organization_id, v2_enabled) values (v_org, true)
    on conflict (organization_id) do update set v2_enabled = true;
  select count(*) into v_before from public.result_workflow_events where organization_id = v_org and event_type = 'settings_changed';

  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  v_failed := false;
  begin perform public.rw_update_settings(60, true); exception when others then v_failed := true; end;
  assert v_failed, 'a non-administrator cannot change the settings';

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  v_failed := false;
  begin perform public.rw_update_settings(0, true); exception when others then v_failed := true; end;
  assert v_failed, 'zero days is refused';
  v_failed := false;
  begin perform public.rw_update_settings(400, true); exception when others then v_failed := true; end;
  assert v_failed, 'more than 365 days is refused';
  r := public.rw_update_settings(45, true);
  assert (r->>'ok')::boolean, 'an administrator can change the settings';

  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  assert (select code_expiry_days from public.result_workflow_settings where organization_id = v_org) = 45, 'code validity saved';
  assert (select auto_notify_parents from public.result_workflow_settings where organization_id = v_org), 'auto-notify saved';
  assert (select count(*) from public.result_workflow_events where organization_id = v_org and event_type = 'settings_changed') = v_before + 1, 'the change is audited';
end
$t$;

select 'SETTINGS FUNCTION TESTS PASSED' as result;
rollback;
