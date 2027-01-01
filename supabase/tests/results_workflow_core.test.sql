-- Results workflow core: generation, validation, submission, return and approval are server-enforced and audited.
-- Builds a complete class inside the transaction (scores, attendance), acts as a real class teacher, administrator
-- and approver through the authenticated role, and rolls everything back.
begin;

create or replace function pg_temp.as_user(p_uid uuid, p_sql text) returns text language plpgsql as $f$
declare v text;
begin
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', p_uid::text, true);
    set local role authenticated;
    execute p_sql into v;
    reset role;
    return coalesce(v, 'OK');
  exception when others then
    return 'ERR: ' || sqlerrm;
  end;
end $f$;

do $t$
declare
  f text;
  v_org uuid; v_grp uuid; v_teacher uuid; v_admin uuid; v_principal uuid; v_approver uuid; v_campus uuid;
  v_term uuid; v_sess uuid; v_bill uuid; v_run uuid; v_rep uuid; v_rep1 uuid;
  r text; j jsonb;
begin
  foreach f in array array[
    'public.rw_content_hash(jsonb)', 'public.rw_grade(numeric,jsonb)', 'public.rw_users_with(uuid,text)', 'public.rw_class_teachers(uuid)',
    'public.rw_caps(uuid,uuid,uuid)', 'public.rw_log(uuid,uuid,uuid,text,text,text,uuid,text[],jsonb)',
    'public.rw_notify(uuid,uuid[],text,text,text,uuid,jsonb)', 'public.rw_compute_report_data(uuid,uuid,uuid)',
    'public.rw_validate_internal(uuid,uuid,uuid)', 'public.rw_invalidate_run(uuid,text,uuid)'] loop
    assert not has_function_privilege('anon', f, 'execute'), f || ' must not be executable by anon';
    assert not has_function_privilege('authenticated', f, 'execute'), f || ' must not be executable by signed-in users';
  end loop;
  foreach f in array array[
    'public.rw_designate(uuid,text,text)', 'public.rw_revoke_designation(uuid,text)', 'public.rw_enable_for_school(boolean,boolean)',
    'public.rw_validate_run(uuid)', 'public.rw_generate(uuid)', 'public.rw_submit(uuid)', 'public.rw_return(uuid,text)', 'public.rw_approve(uuid)'] loop
    assert not has_function_privilege('anon', f, 'execute'), f || ' must not be executable by anon';
    assert has_function_privilege('authenticated', f, 'execute'), f || ' must be callable by signed-in users (checks are inside)';
  end loop;

  select ta.teacher_id, ta.class_id, g.organization_id, g.campus_id into v_teacher, v_grp, v_org, v_campus
  from public.teacher_assignments ta
  join public.groups g on g.id = ta.class_id
  join public.organizations o on o.id = g.organization_id and o.type::text = 'school' and o.current_term_id is not null
  join public.users tu on tu.id = ta.teacher_id and tu.organization_id = g.organization_id and tu.role::text not in ('admin', 'principal')
  where ta.role = 'class_teacher' and coalesce(ta.is_active, true)
    and exists (select 1 from public.users a where a.organization_id = g.organization_id and a.role::text = 'admin')
    and exists (select 1 from public.learners l where l.group_id = g.id and l.is_active = true)
    and exists (select 1 from public.subjects s join public.assessment_components c on c.template_id = s.template_id
                 where s.group_id = g.id and s.is_active = true)
  limit 1;
  if v_org is null then raise notice 'SKIPPED flow tests: no school class with learners, subjects and components'; return; end if;

  select id into v_admin from public.users where organization_id = v_org and role::text = 'admin' limit 1;
  select id into v_principal from public.users where organization_id = v_org and role::text = 'principal' limit 1;
  v_approver := coalesce(v_principal, v_admin);
  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  v_term := public.resolve_current_term(v_campus);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  v_term := coalesce(v_term, (select current_term_id from public.organizations where id = v_org));
  select session_id into v_sess from public.terms where id = v_term;
  v_bill := public._class_billing_term(v_org);

  alter table public.reports disable trigger trg_report_entitlement;
  alter table public.scores disable trigger trg_scores_entitlement;

  -- complete the class: scores, attendance, ratings, and class payment
  insert into public.scores (learner_id, subject_id, component_id, term_id, session_id, score, entered_by)
  select l.id, s.id, c.id, v_term, v_sess, least(1, c.max_score), v_teacher
    from public.learners l
    join public.subjects s on s.group_id = l.group_id and s.is_active = true
    join public.assessment_components c on c.template_id = s.template_id
   where l.group_id = v_grp and l.is_active = true
  on conflict (learner_id, subject_id, component_id, term_id) do update set score = coalesce(public.scores.score, excluded.score);
  insert into public.attendance_summary (learner_id, term_id, present_count, absent_count, late_count, rate)
  select l.id, v_term, 10, 0, 0, 100 from public.learners l
   where l.group_id = v_grp and l.is_active = true
     and not exists (select 1 from public.attendance_summary a where a.learner_id = l.id and a.term_id = v_term);
  if public.org_has_feature(v_org, 'affective_psychomotor') then
    insert into public.domain_ratings (learner_id, term_id, domain_type, trait_name, rating, organization_id)
    select l.id, v_term, d.dt, 'Test trait', '5', v_org from public.learners l cross join (values ('affective'), ('psychomotor')) d(dt)
     where l.group_id = v_grp and l.is_active = true
       and not exists (select 1 from public.domain_ratings x where x.learner_id = l.id and x.term_id = v_term and x.domain_type = d.dt);
  end if;
  delete from public.class_result_entitlements where organization_id = v_org and group_id = v_grp;
  insert into public.class_result_entitlements (organization_id, term_id, group_id, status) values (v_org, v_bill, v_grp, 'covered');

  -- switched off by default
  r := pg_temp.as_user(v_teacher, format('select public.rw_generate(%L)::text', v_grp));
  assert r like 'ERR:%not enabled%', 'generation must be refused until the workflow is enabled: ' || r;

  -- enabling
  r := pg_temp.as_user(v_teacher, 'select public.rw_enable_for_school(true, false)::text');
  assert r like 'ERR:%Only a school administrator%', 'a teacher must not enable the workflow: ' || r;
  if v_principal is null then
    r := pg_temp.as_user(v_admin, format('select public.rw_designate(%L, %L, %L)::text', v_admin, 'approver', 'test'));
    assert r not like 'ERR%', 'an administrator can designate an approver: ' || r;
  end if;
  r := pg_temp.as_user(v_admin, 'select public.rw_enable_for_school(true, false)::text');
  assert r not like 'ERR%', 'an administrator can enable the workflow: ' || r;
  assert (select v2_enabled from public.result_workflow_settings where organization_id = v_org), 'the workflow must be enabled';
  assert public.rw_has_capacity(v_org, v_approver, 'approver'), 'the approver must be designated';

  -- an administrator can never generate or submit
  r := pg_temp.as_user(v_admin, format('select public.rw_generate(%L)::text', v_grp));
  assert r like 'ERR:%class teacher%', 'an administrator must not generate results: ' || r;

  -- generation
  r := pg_temp.as_user(v_teacher, format('select public.rw_generate(%L)::text', v_grp));
  assert r not like 'ERR%', 'the class teacher can generate: ' || r;
  j := r::jsonb;
  assert j->>'ok' = 'true', 'generation must succeed for a complete class: ' || r;
  v_run := (j->>'run_id')::uuid; v_rep1 := (j->>'report_id')::uuid;
  assert (select state from public.result_runs where id = v_run) = 'generated', 'run state must be generated';
  assert (select content_hash from public.reports where id = v_rep1) = public.rw_content_hash((select report_data from public.reports where id = v_rep1)), 'the stored hash must match the data';
  assert (select report_status from public.reports where id = v_rep1) = 'draft', 'a generated version is a draft';

  -- submission
  r := pg_temp.as_user(v_admin, format('select public.rw_submit(%L)::text', v_run));
  assert r like 'ERR:%class teacher%', 'an administrator must not submit: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_approve(%L)::text', v_run));
  assert r like 'ERR:%approver%', 'a teacher must not approve: ' || r;
  r := pg_temp.as_user(v_approver, format('select public.rw_approve(%L)::text', v_run));
  assert r like 'ERR:%invalid_state%', 'nothing can be approved before submission: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_submit(%L)::text', v_run));
  assert r not like 'ERR%', 'the class teacher can submit: ' || r;
  assert (select state from public.result_runs where id = v_run) = 'awaiting_approval', 'run must await approval';
  assert (select report_status from public.reports where id = v_rep1) = 'submitted', 'the report must be submitted';
  assert exists (select 1 from public.notifications where user_id = v_approver and type = 'result_submitted' and report_id = v_rep1), 'the approver must be notified';

  -- approval
  if v_principal is not null then
    r := pg_temp.as_user(v_admin, format('select public.rw_approve(%L)::text', v_run));
    assert r like 'ERR:%approver%', 'an administrator who is not designated must not approve: ' || r;
  end if;
  r := pg_temp.as_user(v_approver, format('select public.rw_approve(%L)::text', v_run));
  assert r not like 'ERR%', 'the approver can approve: ' || r;
  assert (select state from public.result_runs where id = v_run) = 'approved', 'run must be approved';
  assert exists (select 1 from public.result_approvals where run_id = v_run and decision = 'approved' and voided_at is null and content_hash = (select content_hash from public.reports where id = v_rep1)), 'the approval must be tied to the version hash';

  -- a change after approval voids it
  perform public.rw_invalidate_run(v_run, 'test score change', v_teacher);
  assert (select state from public.result_runs where id = v_run) = 'scores_open', 'the run goes back to scores collection';
  assert exists (select 1 from public.result_approvals where run_id = v_run and decision = 'approved' and voided_at is not null), 'the approval must be voided';
  assert (select report_status from public.reports where id = v_rep1) = 'draft', 'the report goes back to draft';

  -- regenerate, submit, return
  r := pg_temp.as_user(v_teacher, format('select public.rw_generate(%L)::text', v_grp));
  assert r not like 'ERR%' and (r::jsonb)->>'ok' = 'true', 'regeneration works: ' || r;
  v_rep := ((r::jsonb)->>'report_id')::uuid;
  assert (select version_no from public.reports where id = v_rep) = 2, 'the second version is numbered 2';
  assert (select report_status from public.reports where id = v_rep1) = 'archived', 'the earlier version is kept, archived';
  r := pg_temp.as_user(v_teacher, format('select public.rw_submit(%L)::text', v_run));
  assert r not like 'ERR%', 'resubmission works: ' || r;
  r := pg_temp.as_user(v_approver, format('select public.rw_return(%L, %L)::text', v_run, '   '));
  assert r like 'ERR:%reason%', 'a return needs a reason: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_return(%L, %L)::text', v_run, 'Mathematics scores look wrong'));
  assert r like 'ERR:%approver%', 'a teacher must not return results: ' || r;
  r := pg_temp.as_user(v_approver, format('select public.rw_return(%L, %L)::text', v_run, 'Mathematics scores look wrong'));
  assert r not like 'ERR%', 'the approver can return results: ' || r;
  assert (select state from public.result_runs where id = v_run) = 'returned', 'run must be returned';
  assert exists (select 1 from public.result_approvals where run_id = v_run and decision = 'returned' and reason = 'Mathematics scores look wrong'), 'the reason must be recorded';
  assert exists (select 1 from public.notifications where user_id = v_teacher and type = 'result_returned' and body like '%Mathematics scores look wrong%'), 'the class teacher must be told why';

  -- stale data cannot be approved
  r := pg_temp.as_user(v_teacher, format('select public.rw_generate(%L)::text', v_grp));
  assert r not like 'ERR%' and (r::jsonb)->>'ok' = 'true', 'regeneration after a return works: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_submit(%L)::text', v_run));
  assert r not like 'ERR%', 'third submission works: ' || r;
  update public.scores set score = case when score >= (select max_score from public.assessment_components where id = scores.component_id) then score - 1 else score + 1 end
   where id = (select sc.id from public.scores sc join public.learners l on l.id = sc.learner_id where l.group_id = v_grp and sc.term_id = v_term limit 1);
  r := pg_temp.as_user(v_approver, format('select public.rw_approve(%L)::text', v_run));
  assert r like 'ERR:%stale_results%' or r like 'ERR:%invalid_state%', 'results that no longer match the scores must not be approved: ' || r;

  -- audit trail
  assert (select count(*) from public.result_workflow_events where run_id = v_run and event_type = 'generated') >= 3, 'generation events recorded';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'submitted'), 'submission recorded';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'approved'), 'approval recorded';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'returned' and detail->>'reason' = 'Mathematics scores look wrong'), 'the return and its reason recorded';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'approval_voided'), 'the voided approval recorded';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'generated' and 'class_teacher' = any (acted_as)), 'the acting capacity is recorded';

  -- settings
  r := pg_temp.as_user(v_teacher, format('select public.rw_designate(%L, %L, null)::text', v_teacher, 'approver'));
  assert r like 'ERR:%Only a school administrator%', 'a teacher must not designate approvers: ' || r;
  if coalesce(array_length(public.rw_users_with(v_org, 'approver'), 1), 0) = 1 then
    r := pg_temp.as_user(v_admin, format('select public.rw_revoke_designation(%L, %L)::text', v_approver, 'approver'));
    assert r like 'ERR:%at least one%', 'the last approver cannot be removed: ' || r;
  end if;

  -- payment is still required
  update public.organizations set subscription_plan = 'free', subscription_status = 'active', subscription_expires_at = null where id = v_org;
  delete from public.class_result_entitlements where organization_id = v_org;
  update public.subscription_invoices set access_until = now() - interval '1 day' where organization_id = v_org;
  update public.founding500_enrollments set promo_expires_at = null where organization_id = v_org;
  r := pg_temp.as_user(v_teacher, format('select public.rw_generate(%L)::text', v_grp));
  assert r like 'ERR:%payment_required%', 'an unpaid class must not generate: ' || r;
end
$t$;

select 'ALL RESULTS WORKFLOW CORE TESTS PASSED' as result;
rollback;
