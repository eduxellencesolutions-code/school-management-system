-- Results workflow tables: read-only to users, protected against edits and deletes, capabilities behave. Rolls back.
begin;

create or replace function pg_temp.probe(p_uid uuid, p_sql text) returns text language plpgsql as $f$
declare v_rows int; v_out text;
begin
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', p_uid::text, true);
    set local role authenticated;
    execute p_sql;
    get diagnostics v_rows = row_count;
    v_out := case when v_rows > 0 then 'ALLOWED' else 'NO_ROWS' end;
    raise exception 'probe_done';
  exception when others then
    if sqlerrm <> 'probe_done' then v_out := 'BLOCKED: ' || sqlerrm; end if;
  end;
  return v_out;
end $f$;

do $t$
declare
  t text; p text; f text; ok boolean;
  v_org uuid; v_grp uuid; v_term uuid; v_teacher uuid; v_admin uuid;
  v_run uuid; v_rep uuid; v_ev bigint; v_appr uuid; v_pub uuid;
begin
  foreach t in array array['result_workflow_settings', 'result_role_designations', 'result_runs', 'result_approvals',
                           'result_publications', 'result_corrections', 'result_workflow_events', 'published_learner_results'] loop
    assert (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass), 'row security is OFF on ' || t;
    assert not has_table_privilege('anon', 'public.' || t, 'select'), t || ' must not be readable by anon';
    assert has_table_privilege('authenticated', 'public.' || t, 'select'), t || ' must be readable by signed-in users (through row security)';
    foreach p in array array['insert', 'update', 'delete'] loop
      assert not has_table_privilege('authenticated', 'public.' || t, p), t || ' must not allow ' || p || ' by signed-in users';
    end loop;
    assert has_table_privilege('service_role', 'public.' || t, 'insert'), t || ' must be writable by the server';
  end loop;

  foreach f in array array['public.rw_v2_enabled(uuid)', 'public.rw_can_view_org_history(uuid)', 'public.rw_has_capacity(uuid,uuid,text)', 'public.rw_is_class_teacher(uuid,uuid)'] loop
    assert not has_function_privilege('anon', f, 'execute'), f || ' must not be executable by anon';
  end loop;

  select ta.teacher_id, ta.class_id, g.organization_id into v_teacher, v_grp, v_org
  from public.teacher_assignments ta
  join public.groups g on g.id = ta.class_id
  join public.organizations o on o.id = g.organization_id and o.type::text = 'school'
  join public.users tu on tu.id = ta.teacher_id and tu.organization_id = g.organization_id and tu.role::text not in ('admin', 'principal')
  where ta.role = 'class_teacher' and coalesce(ta.is_active, true)
    and exists (select 1 from public.users a where a.organization_id = g.organization_id and a.role::text = 'admin')
  limit 1;
  if v_org is null then raise notice 'SKIPPED fixture tests: no school with a class teacher and an administrator'; return; end if;
  select id into v_admin from public.users where organization_id = v_org and role::text = 'admin' limit 1;
  select current_term_id into v_term from public.organizations where id = v_org;

  alter table public.reports disable trigger trg_report_entitlement;
  insert into public.reports (organization_id, group_id, term_id, type, status, report_status, created_by, report_data)
    values (v_org, v_grp, v_term, 'broadsheet', 'ready', 'draft', v_teacher, '{"preview":false,"learners":[]}') returning id into v_rep;
  insert into public.result_runs (organization_id, group_id, term_id, current_report_id) values (v_org, v_grp, v_term, v_rep) returning id into v_run;
  insert into public.result_workflow_events (organization_id, run_id, report_id, event_type, actor_id) values (v_org, v_run, v_rep, 'test', v_admin) returning id into v_ev;

  -- audit trail is append-only, even for the database owner
  ok := false; begin update public.result_workflow_events set event_type = 'changed' where id = v_ev; exception when others then ok := true; end;
  assert ok, 'audit events must not be updatable';
  ok := false; begin delete from public.result_workflow_events where id = v_ev; exception when others then ok := true; end;
  assert ok, 'audit events must not be deletable';
  ok := false; begin delete from public.result_runs where id = v_run; exception when others then ok := true; end;
  assert ok, 'runs must not be deletable';

  -- approvals: a return needs a reason; only voiding is allowed; voided stays voided
  ok := false; begin
    insert into public.result_approvals (organization_id, run_id, report_id, version_no, content_hash, decision, decided_by)
      values (v_org, v_run, v_rep, 1, 'h', 'returned', v_admin);
  exception when others then ok := true; end;
  assert ok, 'a return without a reason must be refused';
  insert into public.result_approvals (organization_id, run_id, report_id, version_no, content_hash, decision, decided_by)
    values (v_org, v_run, v_rep, 1, 'h', 'approved', v_admin) returning id into v_appr;
  ok := false; begin update public.result_approvals set decision = 'returned', reason = 'x' where id = v_appr; exception when others then ok := true; end;
  assert ok, 'an approval must not be edited';
  update public.result_approvals set voided_at = now(), voided_by = v_admin, voided_reason = 'score changed' where id = v_appr;
  ok := false; begin update public.result_approvals set voided_reason = 'again' where id = v_appr; exception when others then ok := true; end;
  assert ok, 'a voided approval must not change';

  -- publications: one current per run; only superseding is allowed
  insert into public.result_publications (organization_id, run_id, report_id, version_no, published_by, student_count)
    values (v_org, v_run, v_rep, 1, v_admin, 1) returning id into v_pub;
  ok := false; begin
    insert into public.result_publications (organization_id, run_id, report_id, version_no, published_by, student_count)
      values (v_org, v_run, v_rep, 2, v_admin, 1);
  exception when others then ok := true; end;
  assert ok, 'only one current publication per run';
  ok := false; begin update public.result_publications set student_count = 99 where id = v_pub; exception when others then ok := true; end;
  assert ok, 'a publication must not be edited';
  update public.result_publications set is_current = false, superseded_at = now() where id = v_pub;

  -- capabilities
  assert public.rw_has_capacity(v_org, v_admin, 'publisher'), 'an administrator can publish by default';
  assert not public.rw_has_capacity(v_org, v_admin, 'approver'), 'an administrator is not an approver unless designated';
  assert not public.rw_has_capacity(v_org, v_teacher, 'publisher'), 'a teacher cannot publish';
  insert into public.result_role_designations (organization_id, user_id, capacity, assigned_by) values (v_org, v_admin, 'approver', v_admin);
  assert public.rw_has_capacity(v_org, v_admin, 'approver'), 'a designated administrator can approve';
  update public.result_role_designations set revoked_at = now(), revoked_by = v_admin where organization_id = v_org and user_id = v_admin and capacity = 'approver';
  assert not public.rw_has_capacity(v_org, v_admin, 'approver'), 'a revoked designation no longer applies';

  -- read access
  assert pg_temp.probe(v_teacher, 'select 1 / (select count(*) from public.result_runs)::int') = 'ALLOWED', 'the class teacher can read their class run';
  assert pg_temp.probe(v_admin, 'select 1 / (select count(*) from public.result_runs)::int') = 'ALLOWED', 'an administrator can read runs';
  assert pg_temp.probe(v_teacher, format($q$update public.result_runs set state = 'approved' where id = %L$q$, v_run)) like 'BLOCKED%', 'a teacher must not change run state directly';
  assert pg_temp.probe(v_admin, format($q$update public.result_runs set state = 'published' where id = %L$q$, v_run)) like 'BLOCKED%', 'an administrator must not change run state directly';
  assert pg_temp.probe(v_admin, format($q$insert into public.result_approvals (organization_id, run_id, report_id, version_no, content_hash, decision, decided_by) values (%L,%L,%L,1,'h','approved',%L)$q$, v_org, v_run, v_rep, v_admin)) like 'BLOCKED%', 'nobody can record an approval directly';
  assert pg_temp.probe(v_admin, format($q$delete from public.result_workflow_events where run_id = %L$q$, v_run)) like 'BLOCKED%', 'nobody can delete audit events through the API';
end
$t$;

select 'ALL RESULTS WORKFLOW SCHEMA TESTS PASSED' as result;
rollback;
