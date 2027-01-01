-- Results workflow part 3: publication locks automatically, scores freeze, corrections follow the approved path,
-- remarks are audited, and direct API shortcuts are refused. Builds a complete class inside the transaction; rolls back.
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
  v_term uuid; v_sess uuid; v_bill uuid; v_run uuid; v_rep1 uuid; v_rep2 uuid; v_rep3 uuid; v_pub1 uuid; v_pub2 uuid; v_cor uuid;
  v_sc uuid; v_learner uuid; v_n int; r text; v_edit text; v_admin_pure boolean;
begin
  foreach f in array array[
    'public.rw_publish(uuid)', 'public.rw_request_correction(uuid,text)', 'public.rw_decide_correction(uuid,boolean,text)',
    'public.rw_reopen_for_correction(uuid)', 'public.rw_update_remarks(uuid,uuid,text,text)', 'public.rw_review_summary(uuid)'] loop
    assert not has_function_privilege('anon', f, 'execute'), f || ' must not be executable by anon';
    assert has_function_privilege('authenticated', f, 'execute'), f || ' must be callable by signed-in users (checks are inside)';
  end loop;
  assert pg_get_functiondef('public.trg_report_published_event'::regproc) like '%new.run_id is null%', 'the legacy publish automation must skip workflow reports';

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

  select u.id into v_admin from public.users u
   where u.organization_id = v_org and u.role::text = 'admin'
   order by (exists (select 1 from public.teacher_assignments ta where ta.teacher_id = u.id and coalesce(ta.is_active, true))
             or exists (select 1 from public.groups g where g.instructor_id = u.id)
             or exists (select 1 from public.subjects s where s.instructor_id = u.id or s.teacher_id = u.id)) asc
   limit 1;
  v_admin_pure := not (exists (select 1 from public.teacher_assignments ta where ta.teacher_id = v_admin and coalesce(ta.is_active, true)
                                 and (ta.class_id = v_grp or ta.subject_id in (select id from public.subjects where group_id = v_grp)))
                       or exists (select 1 from public.groups g where g.id = v_grp and g.instructor_id = v_admin)
                       or exists (select 1 from public.subjects s where s.group_id = v_grp and (s.instructor_id = v_admin or s.teacher_id = v_admin)));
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

  if v_principal is null then
    r := pg_temp.as_user(v_admin, format('select public.rw_designate(%L, %L, %L)::text', v_admin, 'approver', 'test'));
    assert r not like 'ERR%', 'designate: ' || r;
  end if;
  r := pg_temp.as_user(v_admin, 'select public.rw_enable_for_school(true, false)::text');
  assert r not like 'ERR%', 'enable: ' || r;

  select sc.id into v_sc from public.scores sc join public.learners l on l.id = sc.learner_id
   where l.group_id = v_grp and sc.term_id = v_term limit 1;
  v_edit := format('update public.scores set score = case when score > 0 then score - 0.25 else score + 0.25 end where id = %L returning id::text', v_sc);

  -- generate and submit
  r := pg_temp.as_user(v_teacher, format('select public.rw_generate(%L)::text', v_grp));
  assert r not like 'ERR%' and (r::jsonb)->>'ok' = 'true', 'generate: ' || r;
  v_run := ((r::jsonb)->>'run_id')::uuid; v_rep1 := ((r::jsonb)->>'report_id')::uuid;
  r := pg_temp.as_user(v_teacher, format('select public.rw_submit(%L)::text', v_run));
  assert r not like 'ERR%', 'submit: ' || r;

  -- freeze while awaiting approval; administrators can never write scores
  r := pg_temp.as_user(v_teacher, v_edit);
  assert r like 'ERR:%submitted%', 'scores must be frozen once submitted: ' || r;
  r := pg_temp.as_user(v_admin, v_edit);
  assert r like 'ERR%' and (r like '%Administrators%' or not v_admin_pure), 'an administrator must not change scores: ' || r;

  -- frozen after approval; editable after a return
  r := pg_temp.as_user(v_approver, format('select public.rw_approve(%L)::text', v_run));
  assert r not like 'ERR%', 'approve: ' || r;
  r := pg_temp.as_user(v_teacher, v_edit);
  assert r like 'ERR:%submitted%', 'scores must stay frozen while approved: ' || r;
  r := pg_temp.as_user(v_approver, format('select public.rw_return(%L, %L)::text', v_run, 'Please recheck one score'));
  assert r not like 'ERR%', 'return: ' || r;
  r := pg_temp.as_user(v_teacher, v_edit);
  assert r not like 'ERR%', 'after a return the class teacher can edit scores: ' || r;
  r := pg_temp.as_user(v_admin, v_edit);
  assert r like 'ERR:%Administrators%' or not v_admin_pure, 'an administrator must still not change scores after a return: ' || r;

  -- regenerate, submit, approve, publish
  r := pg_temp.as_user(v_teacher, format('select public.rw_generate(%L)::text', v_grp));
  assert r not like 'ERR%' and (r::jsonb)->>'ok' = 'true', 'regenerate: ' || r;
  v_rep2 := ((r::jsonb)->>'report_id')::uuid;
  select jsonb_array_length(report_data->'learners') into v_n from public.reports where id = v_rep2;
  v_learner := (select (report_data->'learners'->0->>'learner_id')::uuid from public.reports where id = v_rep2);
  r := pg_temp.as_user(v_teacher, format('select public.rw_submit(%L)::text', v_run));
  assert r not like 'ERR%', 'resubmit: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_publish(%L)::text', v_run));
  assert r like 'ERR:%publisher%', 'a teacher must not publish: ' || r;
  r := pg_temp.as_user(v_admin, format('select public.rw_publish(%L)::text', v_run));
  assert r like 'ERR:%invalid_state%', 'nothing can be published before approval: ' || r;
  r := pg_temp.as_user(v_approver, format('select public.rw_approve(%L)::text', v_run));
  assert r not like 'ERR%', 'approve again: ' || r;
  r := pg_temp.as_user(v_admin, format('select public.rw_publish(%L)::text', v_run));
  assert r not like 'ERR%' and (r::jsonb)->>'ok' = 'true', 'the administrator can publish approved results: ' || r;
  v_pub1 := ((r::jsonb)->>'publication_id')::uuid;
  assert (r::jsonb)->>'student_count' = v_n::text, 'the publication counts every student';

  assert (select state from public.result_runs where id = v_run) = 'published', 'run is published';
  assert (select report_status from public.reports where id = v_rep2) = 'published', 'the report is published';
  assert (select locked from public.reports where id = v_rep2), 'publication locks the report automatically';
  assert (select published_by from public.reports where id = v_rep2) = v_admin, 'the publisher is recorded';
  assert (select count(*) from public.published_learner_results where run_id = v_run and superseded_at is null) = v_n, 'one snapshot per student';
  assert (select count(*) from public.result_publications where run_id = v_run and is_current) = 1, 'one current publication';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'published'), 'publication audited';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'locked'), 'lock audited';
  assert not exists (select 1 from public.message_automation_events where payload->>'report_id' = v_rep2::text), 'the legacy parent message automation must not fire';

  -- locked: no score edits, no shortcuts through the API
  r := pg_temp.as_user(v_teacher, v_edit);
  assert r like 'ERR:%published and locked%', 'published scores must be locked: ' || r;
  r := pg_temp.as_user(v_teacher, format($q$update public.reports set student_remarks = '{}'::jsonb where id = %L returning id::text$q$, v_rep2));
  assert r like 'ERR%', 'a direct remark edit on a workflow report must be refused: ' || r;
  r := pg_temp.as_user(v_admin, format($q$update public.reports set report_status = 'submitted' where id = %L returning id::text$q$, v_rep2));
  assert r like 'ERR%', 'an administrator must not unpublish through the API: ' || r;
  r := pg_temp.as_user(v_admin, format($q$delete from public.reports where id = %L returning id::text$q$, v_rep2));
  assert r like 'ERR%', 'an administrator must not delete a workflow report: ' || r;
  r := pg_temp.as_user(v_admin, format($q$insert into public.reports (organization_id, group_id, term_id, type, status, report_status, created_by, report_data)
       values (%L,%L,%L,'broadsheet','ready','draft',%L,'{"preview":false,"learners":[]}') returning id::text$q$, v_org, v_grp, v_term, v_admin));
  assert r like 'ERR:%workflow%', 'a direct broadsheet insert must be refused in a workflow school: ' || r;

  -- remarks after publication: allowed, audited, reflected for parents, no reopening
  r := pg_temp.as_user(v_teacher, format('select public.rw_update_remarks(%L, %L, %L, null)::text', v_run, v_learner, 'Good effort'));
  assert r not like 'ERR%', 'the class teacher can correct a remark: ' || r;
  assert (select data->'remarks'->>'teacher_remark' from public.published_learner_results where run_id = v_run and learner_id = v_learner and superseded_at is null) = 'Good effort', 'the parent-facing remark is updated';
  assert (select state from public.result_runs where id = v_run) = 'published', 'a remark change must not reopen approval';
  r := pg_temp.as_user(v_admin, format('select public.rw_update_remarks(%L, %L, %L, null)::text', v_run, v_learner, 'Admin edit'));
  assert r like 'ERR:%class teacher%', 'an administrator must not edit remarks: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_update_remarks(%L, %L, null, %L)::text', v_run, v_learner, 'Teacher writing principal remark'));
  assert r like 'ERR:%approver%', 'a teacher must not edit the principal remark after submission: ' || r;
  r := pg_temp.as_user(v_approver, format('select public.rw_update_remarks(%L, %L, null, %L)::text', v_run, v_learner, 'Well done'));
  assert r not like 'ERR%', 'the approver can correct the principal remark: ' || r;
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'remark_updated' and detail->>'learner_id' = v_learner::text), 'remark changes are audited';

  -- approval-centre data
  r := pg_temp.as_user(v_approver, format('select public.rw_review_summary(%L)::text', v_run));
  assert r not like 'ERR%' and (r::jsonb)->>'students' = v_n::text, 'the review summary counts the students: ' || r;
  assert jsonb_array_length((r::jsonb)->'subjects') > 0, 'the review summary has subject analysis';

  -- corrections: request, authorise, reopen, correct, approve, republish
  r := pg_temp.as_user(v_teacher, format('select public.rw_request_correction(%L, %L)::text', v_run, '  '));
  assert r like 'ERR:%reason%', 'a correction needs a reason: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_request_correction(%L, %L)::text', v_run, 'A score was entered wrongly'));
  assert r not like 'ERR%', 'the class teacher can request a correction: ' || r;
  v_cor := ((r::jsonb)->>'correction_id')::uuid;
  assert (select state from public.result_runs where id = v_run) = 'correction_requested', 'run awaits the decision';
  r := pg_temp.as_user(v_teacher, v_edit);
  assert r like 'ERR:%locked%', 'scores stay locked while a correction is pending: ' || r;
  if v_approver <> v_admin then
    r := pg_temp.as_user(v_admin, format('select public.rw_decide_correction(%L, true, null)::text', v_cor));
    assert r like 'ERR:%approver%', 'an administrator who is not an approver must not authorise corrections: ' || r;
  end if;
  r := pg_temp.as_user(v_approver, format('select public.rw_decide_correction(%L, false, null)::text', v_cor));
  assert r like 'ERR:%note%', 'declining needs a note: ' || r;
  r := pg_temp.as_user(v_approver, format('select public.rw_decide_correction(%L, true, null)::text', v_cor));
  assert r not like 'ERR%', 'the approver can authorise a correction: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_reopen_for_correction(%L)::text', v_cor));
  assert r like 'ERR:%administrator%', 'a teacher must not reopen results: ' || r;
  r := pg_temp.as_user(v_teacher, v_edit);
  assert r like 'ERR:%locked%', 'scores stay locked until the administrator reopens: ' || r;
  r := pg_temp.as_user(v_admin, format('select public.rw_reopen_for_correction(%L)::text', v_cor));
  assert r not like 'ERR%', 'the administrator can reopen an authorised correction: ' || r;
  assert (select state from public.result_runs where id = v_run) = 'reopened', 'run is reopened';
  assert (select parent_visible from (select count(*) > 0 as parent_visible from public.published_learner_results where run_id = v_run and superseded_at is null) x), 'parents still see the published version meanwhile';
  r := pg_temp.as_user(v_teacher, v_edit);
  assert r not like 'ERR%', 'the teacher can correct scores after reopening: ' || r;
  r := pg_temp.as_user(v_teacher, format('select public.rw_generate(%L)::text', v_grp));
  assert r not like 'ERR%' and (r::jsonb)->>'ok' = 'true', 'regenerate after reopening: ' || r;
  v_rep3 := ((r::jsonb)->>'report_id')::uuid;
  assert (select report_status from public.reports where id = v_rep2) = 'published', 'the published version is untouched while the correction is prepared';
  r := pg_temp.as_user(v_teacher, format('select public.rw_submit(%L)::text', v_run));
  assert r not like 'ERR%', 'submit the correction: ' || r;
  r := pg_temp.as_user(v_approver, format('select public.rw_approve(%L)::text', v_run));
  assert r not like 'ERR%', 'approve the correction: ' || r;
  r := pg_temp.as_user(v_admin, format('select public.rw_publish(%L)::text', v_run));
  assert r not like 'ERR%' and (r::jsonb)->>'ok' = 'true', 'republish: ' || r;
  v_pub2 := ((r::jsonb)->>'publication_id')::uuid;
  assert (r::jsonb)->>'material' = 'true', 'a score change is a material correction: ' || r;
  assert (select is_current from public.result_publications where id = v_pub1) = false, 'the previous publication is superseded';
  assert (select superseded_by from public.result_publications where id = v_pub1) = v_pub2, 'the supersession is linked';
  assert (select count(*) from public.published_learner_results where publication_id = v_pub1 and superseded_at is null) = 0, 'old snapshots are no longer current';
  assert (select count(*) from public.published_learner_results where publication_id = v_pub2 and superseded_at is null) = v_n, 'new snapshots are current';
  assert (select report_status from public.reports where id = v_rep2) = 'archived' and (select locked from public.reports where id = v_rep2), 'the previous published version is retained, archived and locked';
  assert (select locked from public.reports where id = v_rep3), 'the republished version is locked automatically';
  assert (select status from public.result_corrections where id = v_cor) = 'completed', 'the correction is completed';
  assert (select new_publication_id from public.result_corrections where id = v_cor) = v_pub2, 'the correction links to the new publication';
  assert (select change_summary->>'material' from public.result_publications where id = v_pub2) = 'true', 'the change summary is recorded for parent notification';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'correction_requested'), 'correction request audited';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'correction_authorised'), 'authorisation audited';
  assert exists (select 1 from public.result_workflow_events where run_id = v_run and event_type = 'reopened_for_correction'), 'reopening audited';
end
$t$;

select 'ALL RESULTS WORKFLOW PUBLISH TESTS PASSED' as result;
rollback;
