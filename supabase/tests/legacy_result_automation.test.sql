-- The legacy "results published" SMS automation still works for ordinary reports and stays silent for governed ones. Rolls back.
begin;

do $t$
declare v_org uuid; v_grp uuid; v_term uuid; v_admin uuid; v_l1 uuid; v_run uuid; v_rep uuid; v_rep2 uuid; n int;
begin
  select g.organization_id, g.id into v_org, v_grp
    from public.groups g join public.organizations o on o.id = g.organization_id and o.type::text = 'school' and o.current_term_id is not null
   where exists (select 1 from public.users a where a.organization_id = g.organization_id and a.role::text = 'admin')
     and exists (select 1 from public.learners l where l.group_id = g.id and l.is_active = true)
   limit 1;
  if v_org is null then raise notice 'SKIPPED: no school class with a learner and an administrator'; return; end if;
  select id into v_admin from public.users where organization_id = v_org and role::text = 'admin' limit 1;
  select current_term_id into v_term from public.organizations where id = v_org;
  select l.id into v_l1 from public.learners l where l.group_id = v_grp and l.is_active = true limit 1;

  update public.message_automation_settings set results_enabled = true where organization_id = v_org;
  if not found then insert into public.message_automation_settings (organization_id, results_enabled) values (v_org, true); end if;
  delete from public.message_automation_events where organization_id = v_org and trigger_type = 'result_published';
  alter table public.reports disable trigger trg_report_entitlement;

  insert into public.result_runs (organization_id, group_id, term_id, state) values (v_org, v_grp, v_term, 'published') returning id into v_run;
  insert into public.reports (organization_id, group_id, term_id, type, status, report_status, created_by, report_data, run_id, version_no, content_hash)
    values (v_org, v_grp, v_term, 'broadsheet', 'ready', 'published', v_admin, '{"learners":[]}', v_run, 1, 'h') returning id into v_rep;
  select count(*) into n from public.message_automation_events where organization_id = v_org and trigger_type = 'result_published';
  assert n = 0, 'a governed report must not queue the legacy result automation';

  insert into public.reports (organization_id, learner_id, term_id, type, status, report_status, created_by, report_data)
    values (v_org, v_l1, v_term, 'broadsheet', 'ready', 'published', v_admin, '{"learners":[]}') returning id into v_rep2;
  select count(*) into n from public.message_automation_events where organization_id = v_org and trigger_type = 'result_published' and payload->>'report_id' = v_rep2::text;
  assert n = 1, 'an ordinary report still queues the legacy result automation';
end
$t$;

select 'LEGACY RESULT AUTOMATION TESTS PASSED' as result;
rollback;
