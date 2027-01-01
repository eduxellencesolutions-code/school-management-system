-- A parent can read only their own child's locked copy, and after the migration can no longer read the whole report row.
-- The migration is applied inside this transaction and rolled back, so it is safe to run before release.
begin;

do $a$
declare
  v_org uuid; v_grp uuid; v_term uuid; v_admin uuid; v_l1 uuid; v_l2 uuid; v_x uuid; v_p uuid; v_run uuid; v_rep uuid; v_pub uuid; n int;
begin
  select g.organization_id, g.id into v_org, v_grp
    from public.groups g join public.organizations o on o.id = g.organization_id and o.type::text = 'school' and o.current_term_id is not null
   where (select count(*) from public.learners l where l.group_id = g.id and l.is_active = true) >= 2
     and exists (select 1 from public.users a where a.organization_id = g.organization_id and a.role::text = 'admin')
   limit 1;
  if v_org is null then raise exception 'SKIP_FIXTURE: no school class with two learners'; end if;
  select id into v_admin from public.users where organization_id = v_org and role::text = 'admin' limit 1;
  select current_term_id into v_term from public.organizations where id = v_org;
  select l.id into v_l1 from public.learners l where l.group_id = v_grp and l.is_active = true order by l.id limit 1;
  select l.id into v_l2 from public.learners l where l.group_id = v_grp and l.is_active = true order by l.id offset 1 limit 1;
  select au.id into v_x from auth.users au where not exists (select 1 from public.users u where u.id = au.id)
     and not exists (select 1 from public.parent_accounts pa where pa.auth_user_id = au.id) limit 1;
  if v_x is null then raise exception 'SKIP_FIXTURE: no spare auth user for the test parent'; end if;

  insert into public.parent_accounts (full_name, email, phone, auth_user_id, access_code_active)
    values ('Policy Test Parent', 'policy.test@example.com', '08039990001', v_x, true) returning id into v_p;
  insert into public.parent_learner_links (parent_id, learner_id) values (v_p, v_l1);

  alter table public.reports disable trigger trg_report_entitlement;
  insert into public.result_runs (organization_id, group_id, term_id, state) values (v_org, v_grp, v_term, 'published') returning id into v_run;
  insert into public.reports (organization_id, group_id, term_id, type, status, report_status, created_by, report_data, run_id, version_no, content_hash, deleted)
    values (v_org, v_grp, v_term, 'broadsheet', 'ready', 'published', v_admin,
            jsonb_build_object('learners', jsonb_build_array(jsonb_build_object('learner_id', v_l1, 'average', 70), jsonb_build_object('learner_id', v_l2, 'average', 50))),
            v_run, 1, 'h', false) returning id into v_rep;
  insert into public.result_publications (organization_id, run_id, report_id, version_no, published_by, student_count)
    values (v_org, v_run, v_rep, 1, v_admin, 2) returning id into v_pub;
  insert into public.published_learner_results (organization_id, publication_id, run_id, learner_id, group_id, term_id, data)
    values (v_org, v_pub, v_run, v_l1, v_grp, v_term, '{"entry":{"average":70}}'::jsonb),
           (v_org, v_pub, v_run, v_l2, v_grp, v_term, '{"entry":{"average":50}}'::jsonb);

  perform set_config('test.rep', v_rep::text, true);
  perform set_config('test.run', v_run::text, true);
  perform set_config('test.x', v_x::text, true);

  perform set_config('request.jwt.claims', json_build_object('sub', v_x, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_x::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.reports where id = v_rep;
  execute 'reset role';
  assert n = 1, 'before the migration the parent can read the whole report row (this is the leak being closed)';
end
$a$;

drop policy if exists "parents can view published reports for their linked children" on public.reports;

do $b$
declare v_rep uuid := current_setting('test.rep')::uuid; v_x uuid := current_setting('test.x')::uuid; v_run uuid := current_setting('test.run')::uuid; n int; m int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_x, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_x::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.reports where id = v_rep;
  select count(*) into m from public.published_learner_results where run_id = v_run;
  execute 'reset role';
  assert n = 0, 'after the migration the parent cannot read the whole report row';
  assert m = 1, 'the parent can still read exactly their own child''s locked copy';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end
$b$;

select 'PARENT RESULT ACCESS TESTS PASSED' as result;
rollback;
