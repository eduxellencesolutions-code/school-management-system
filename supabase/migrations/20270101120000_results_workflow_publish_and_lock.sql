-- Results governance, part 3: publication with automatic lock, corrections, remarks, score freeze, report lockdown,
-- approval-centre data. Nothing changes for a school until its workflow switch is on.
begin;

alter table public.result_publications add column if not exists change_summary jsonb;

-- ---------------------------------------------------------------- publication
create or replace function public.rw_publish(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_org uuid; v_run public.result_runs%rowtype; v_rep public.reports%rowtype;
  v_appr public.result_approvals%rowtype; v_prev public.result_publications%rowtype; v_prev_rep public.reports%rowtype;
  v_now_hash text; v_sep boolean; v_self boolean; v_pub uuid := gen_random_uuid(); v_count int; v_avg numeric;
  v_changed uuid[] := '{}'; v_material boolean := false; v_summary jsonb; v_gname text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select * into v_run from public.result_runs where id = p_run for update;
  if not found or v_run.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  if not public.rw_has_capacity(v_org, v_uid, 'publisher') then
    raise exception 'Only a school administrator (or a designated publisher) can publish' using errcode = '42501';
  end if;
  if v_run.state <> 'approved' then raise exception 'invalid_state:%', v_run.state; end if;

  select * into v_rep from public.reports where id = v_run.current_report_id for update;
  select * into v_appr from public.result_approvals
   where run_id = p_run and report_id = v_rep.id and decision = 'approved' and voided_at is null and content_hash = v_rep.content_hash
   order by decided_at desc limit 1;
  if not found then raise exception 'approval_missing'; end if;
  v_now_hash := public.rw_content_hash(public.rw_compute_report_data(v_org, v_run.group_id, v_run.term_id));
  if v_now_hash is distinct from v_rep.content_hash then raise exception 'stale_results'; end if;
  select coalesce(s.require_separate_publisher, false) into v_sep from public.result_workflow_settings s where s.organization_id = v_org;
  v_self := v_appr.decided_by = v_uid;
  if coalesce(v_sep, false) and v_self then
    raise exception 'This school requires a different person to publish than the one who approved';
  end if;

  v_count := jsonb_array_length(v_rep.report_data->'learners');
  select coalesce(avg((e->>'overall_total')::numeric), 0) into v_avg from jsonb_array_elements(v_rep.report_data->'learners') e;

  select * into v_prev from public.result_publications where run_id = p_run and is_current;
  if found then
    select * into v_prev_rep from public.reports where id = v_prev.report_id;
    select coalesce(array_agg((n.e->>'learner_id')::uuid), '{}'::uuid[]) into v_changed
      from jsonb_array_elements(v_rep.report_data->'learners') n(e)
     where not exists (select 1 from jsonb_array_elements(v_prev_rep.report_data->'learners') o(e) where o.e = n.e);
    v_material := coalesce(array_length(v_changed, 1), 0) > 0;
    update public.result_publications set is_current = false, superseded_at = now() where id = v_prev.id;
    update public.published_learner_results set superseded_at = now() where run_id = p_run and superseded_at is null;
    if v_prev.report_id is distinct from v_rep.id then
      update public.reports set report_status = 'archived' where id = v_prev.report_id;
    end if;
  end if;
  v_summary := jsonb_build_object('previous_publication_id', v_prev.id, 'material', v_material, 'changed_learner_ids', to_jsonb(v_changed));

  update public.reports
     set report_status = 'published', published_by = v_uid, published_at = now(), locked = true, locked_by = v_uid, locked_at = now()
   where id = v_rep.id;

  insert into public.result_publications (id, organization_id, run_id, report_id, version_no, published_by, acted_as, student_count, change_summary)
  values (v_pub, v_org, p_run, v_rep.id, v_rep.version_no, v_uid, public.rw_caps(v_org, v_uid, v_run.group_id), v_count, v_summary);
  if v_prev.id is not null then
    update public.result_publications set superseded_by = v_pub where id = v_prev.id;
  end if;

  insert into public.published_learner_results (organization_id, publication_id, run_id, learner_id, group_id, term_id, session_id, data)
  select v_org, v_pub, p_run, (e->>'learner_id')::uuid, v_run.group_id, v_run.term_id, v_run.session_id,
         jsonb_build_object('entry', e, 'class_size', v_count, 'class_average_total', round(v_avg, 1),
                            'term_name', v_rep.report_data->>'term_name', 'session_name', v_rep.report_data->>'session_name',
                            'grading_system', v_rep.report_data->'grading_system', 'version_no', v_rep.version_no,
                            'published_at', now(), 'remarks', coalesce(v_rep.student_remarks->(e->>'learner_id'), '{}'::jsonb))
    from jsonb_array_elements(v_rep.report_data->'learners') e;

  update public.result_runs
     set state = 'published', published_report_id = v_rep.id, current_report_id = v_rep.id, state_changed_at = now(), updated_at = now()
   where id = p_run;
  update public.result_corrections set status = 'completed', completed_at = now(), new_publication_id = v_pub
   where run_id = p_run and status = 'reopened';

  perform public.rw_log(v_org, p_run, v_rep.id, 'published', 'approved', 'published', v_uid, public.rw_caps(v_org, v_uid, v_run.group_id),
    jsonb_build_object('publication_id', v_pub, 'version_no', v_rep.version_no, 'student_count', v_count, 'material_correction', v_material,
                       'changed_learners', coalesce(array_length(v_changed, 1), 0), 'approved_by', v_appr.decided_by,
                       'self_publication', v_self, 'parent_notification', 'pending'));
  perform public.rw_log(v_org, p_run, v_rep.id, 'locked', 'published', 'published', v_uid, public.rw_caps(v_org, v_uid, v_run.group_id),
    jsonb_build_object('publication_id', v_pub, 'automatic', true));
  select name into v_gname from public.groups where id = v_run.group_id;
  perform public.rw_notify(v_org, public.rw_class_teachers(v_run.group_id) || public.rw_users_with(v_org, 'approver'),
    'result_published', case when v_prev.id is not null then 'Corrected results published' else 'Results published' end,
    format('%s results were published and locked (%s students).', coalesce(v_gname, 'A class'), v_count), v_rep.id,
    jsonb_build_object('run_id', p_run, 'publication_id', v_pub, 'link', '/reports'));
  return jsonb_build_object('ok', true, 'publication_id', v_pub, 'student_count', v_count, 'material', v_material, 'parent_notification', 'pending');
end $$;

-- ---------------------------------------------------------------- corrections after publication
create or replace function public.rw_request_correction(p_run uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_org uuid; v_run public.result_runs%rowtype; v_pub uuid; v_cor uuid; v_gname text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select * into v_run from public.result_runs where id = p_run for update;
  if not found or v_run.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  if not public.rw_is_class_teacher(v_uid, v_run.group_id) then
    raise exception 'Only the class teacher of this class can do this' using errcode = '42501';
  end if;
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'A reason is required for a correction request'; end if;
  if v_run.state <> 'published' then raise exception 'invalid_state:%', v_run.state; end if;
  select id into v_pub from public.result_publications where run_id = p_run and is_current;
  insert into public.result_corrections (organization_id, run_id, publication_id, reason, requested_by)
  values (v_org, p_run, v_pub, btrim(p_reason), v_uid) returning id into v_cor;
  update public.result_runs set state = 'correction_requested', state_changed_at = now(), updated_at = now() where id = p_run;
  perform public.rw_log(v_org, p_run, v_run.published_report_id, 'correction_requested', 'published', 'correction_requested', v_uid,
    public.rw_caps(v_org, v_uid, v_run.group_id), jsonb_build_object('correction_id', v_cor, 'reason', btrim(p_reason)));
  select name into v_gname from public.groups where id = v_run.group_id;
  perform public.rw_notify(v_org, public.rw_users_with(v_org, 'approver'), 'correction_requested', 'Correction requested',
    format('%s: the class teacher asked to correct published results: %s', coalesce(v_gname, 'A class'), btrim(p_reason)),
    v_run.published_report_id, jsonb_build_object('run_id', p_run, 'correction_id', v_cor, 'link', '/reports'));
  return jsonb_build_object('ok', true, 'correction_id', v_cor);
end $$;

create or replace function public.rw_decide_correction(p_correction uuid, p_authorise boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_org uuid; v_c public.result_corrections%rowtype; v_run public.result_runs%rowtype; v_gname text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select * into v_c from public.result_corrections where id = p_correction for update;
  if not found or v_c.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  select * into v_run from public.result_runs where id = v_c.run_id for update;
  if not public.rw_has_capacity(v_org, v_uid, 'approver') then
    raise exception 'Only a designated results approver can do this' using errcode = '42501';
  end if;
  if v_c.status <> 'requested' or v_run.state <> 'correction_requested' then raise exception 'invalid_state:%', v_c.status; end if;
  if not p_authorise and (p_note is null or length(btrim(p_note)) = 0) then raise exception 'A note is required to decline a correction'; end if;

  update public.result_corrections
     set status = case when p_authorise then 'authorised' else 'rejected' end, decided_by = v_uid, decided_at = now(), decision_note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_correction;
  update public.result_runs set state = case when p_authorise then 'correction_authorised' else 'published' end,
         state_changed_at = now(), updated_at = now() where id = v_run.id;
  perform public.rw_log(v_org, v_run.id, v_run.published_report_id, case when p_authorise then 'correction_authorised' else 'correction_declined' end,
    'correction_requested', case when p_authorise then 'correction_authorised' else 'published' end, v_uid,
    public.rw_caps(v_org, v_uid, v_run.group_id), jsonb_build_object('correction_id', p_correction, 'note', p_note));
  select name into v_gname from public.groups where id = v_run.group_id;
  if p_authorise then
    perform public.rw_notify(v_org, public.rw_users_with(v_org, 'publisher') || public.rw_class_teachers(v_run.group_id),
      'correction_authorised', 'Correction authorised',
      format('%s: the correction was authorised. An administrator must reopen the results for the class teacher.', coalesce(v_gname, 'A class')),
      v_run.published_report_id, jsonb_build_object('run_id', v_run.id, 'correction_id', p_correction, 'link', '/reports'));
  else
    perform public.rw_notify(v_org, public.rw_class_teachers(v_run.group_id), 'correction_declined', 'Correction declined',
      format('%s: the correction request was declined: %s', coalesce(v_gname, 'A class'), btrim(p_note)),
      v_run.published_report_id, jsonb_build_object('run_id', v_run.id, 'correction_id', p_correction, 'link', '/reports'));
  end if;
  return jsonb_build_object('ok', true, 'status', case when p_authorise then 'authorised' else 'rejected' end);
end $$;

create or replace function public.rw_reopen_for_correction(p_correction uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_org uuid; v_c public.result_corrections%rowtype; v_run public.result_runs%rowtype; v_gname text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select * into v_c from public.result_corrections where id = p_correction for update;
  if not found or v_c.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  select * into v_run from public.result_runs where id = v_c.run_id for update;
  if not public.rw_has_capacity(v_org, v_uid, 'publisher') then
    raise exception 'Only a school administrator (or a designated publisher) can reopen results' using errcode = '42501';
  end if;
  if v_c.status <> 'authorised' or v_run.state <> 'correction_authorised' then raise exception 'invalid_state:%', v_c.status; end if;
  update public.result_corrections set status = 'reopened', reopened_by = v_uid, reopened_at = now() where id = p_correction;
  update public.result_runs set state = 'reopened', state_changed_at = now(), updated_at = now() where id = v_run.id;
  perform public.rw_log(v_org, v_run.id, v_run.published_report_id, 'reopened_for_correction', 'correction_authorised', 'reopened', v_uid,
    public.rw_caps(v_org, v_uid, v_run.group_id), jsonb_build_object('correction_id', p_correction));
  select name into v_gname from public.groups where id = v_run.group_id;
  perform public.rw_notify(v_org, public.rw_class_teachers(v_run.group_id), 'correction_reopened', 'Results reopened for correction',
    format('%s: you can now correct the scores, then generate and submit the results again.', coalesce(v_gname, 'A class')),
    v_run.published_report_id, jsonb_build_object('run_id', v_run.id, 'correction_id', p_correction, 'link', '/reports'));
  return jsonb_build_object('ok', true, 'state', 'reopened');
end $$;

-- ---------------------------------------------------------------- remarks (non-material, audited)
create or replace function public.rw_update_remarks(p_run uuid, p_learner uuid, p_teacher_remark text default null,
                                                    p_principal_remark text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_org uuid; v_run public.result_runs%rowtype; v_target uuid; v_rep public.reports%rowtype;
  v_teacher boolean; v_approver boolean; v_patch jsonb; v_old jsonb;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select * into v_run from public.result_runs where id = p_run for update;
  if not found or v_run.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  if p_teacher_remark is null and p_principal_remark is null then raise exception 'Nothing to change'; end if;
  v_teacher := public.rw_is_class_teacher(v_uid, v_run.group_id);
  v_approver := public.rw_has_capacity(v_org, v_uid, 'approver');
  if p_teacher_remark is not null and not v_teacher then
    raise exception 'Only the class teacher can change the teacher remark' using errcode = '42501';
  end if;
  if p_principal_remark is not null and not (v_approver or (v_teacher and v_run.state in ('scores_open', 'generated', 'returned', 'reopened'))) then
    raise exception 'Only the approver can change the principal remark' using errcode = '42501';
  end if;

  v_target := case when v_run.state in ('published', 'correction_requested', 'correction_authorised') then v_run.published_report_id
                    else v_run.current_report_id end;
  if v_target is null then raise exception 'Generate the results before adding remarks'; end if;
  select * into v_rep from public.reports where id = v_target for update;
  if not exists (select 1 from jsonb_array_elements(v_rep.report_data->'learners') e where e->>'learner_id' = p_learner::text) then
    raise exception 'That student is not in this result';
  end if;
  v_old := coalesce(v_rep.student_remarks->(p_learner::text), '{}'::jsonb);
  v_patch := jsonb_strip_nulls(jsonb_build_object('teacher_remark', p_teacher_remark, 'principal_remark', p_principal_remark));

  update public.reports
     set student_remarks = jsonb_set(coalesce(student_remarks, '{}'::jsonb), array[p_learner::text], v_old || v_patch, true)
   where id = v_target;
  if v_target is not distinct from v_run.published_report_id then
    update public.published_learner_results
       set data = jsonb_set(data, '{remarks}', coalesce(data->'remarks', '{}'::jsonb) || v_patch, true)
     where run_id = p_run and learner_id = p_learner and superseded_at is null;
  end if;
  perform public.rw_log(v_org, p_run, v_target, 'remark_updated', v_run.state, v_run.state, v_uid, public.rw_caps(v_org, v_uid, v_run.group_id),
    jsonb_build_object('learner_id', p_learner, 'old', v_old, 'new', v_patch));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- approval-centre data
create or replace function public.rw_review_summary(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_org uuid; v_run public.result_runs%rowtype; v_rep public.reports%rowtype; v_data jsonb; v_val jsonb;
  v_gname text; v_st record; v_subjects jsonb; v_unusual jsonb;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select * into v_run from public.result_runs where id = p_run;
  if not found or v_run.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  if not (public.rw_can_view_org_history(v_org) or public.rw_is_class_teacher(v_uid, v_run.group_id)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select name into v_gname from public.groups where id = v_run.group_id;
  v_val := public.rw_validate_internal(v_org, v_run.group_id, v_run.term_id);
  select * into v_rep from public.reports where id = coalesce(v_run.current_report_id, v_run.published_report_id);
  if v_rep.id is null then
    return jsonb_build_object('run', jsonb_build_object('id', v_run.id, 'state', v_run.state), 'class', v_gname, 'validation', v_val);
  end if;
  v_data := v_rep.report_data;

  select count(*) as n, round(avg((e->>'percentage')::numeric), 1) as avg_pct, round(avg((e->>'average')::numeric), 1) as avg_avg,
         max((e->>'overall_total')::numeric) as hi, min((e->>'overall_total')::numeric) as lo,
         coalesce(stddev_pop((e->>'percentage')::numeric), 0) as sd, avg((e->>'percentage')::numeric) as mean_pct
    into v_st from jsonb_array_elements(v_data->'learners') e;

  select coalesce(jsonb_agg(s.x order by s.x->>'subject'), '[]'::jsonb) into v_subjects from (
    select jsonb_build_object('subject', d->>'subject_name', 'average_percentage', round(avg((d->>'percentage')::numeric), 1),
                              'highest', max((d->>'total')::numeric), 'lowest', min((d->>'total')::numeric),
                              'below_40', count(*) filter (where (d->>'percentage')::numeric < 40)) as x
      from jsonb_array_elements(v_data->'learners') e, jsonb_array_elements(e->'subject_details') d
     group by d->>'subject_id', d->>'subject_name') s;

  select coalesce(jsonb_agg(jsonb_build_object('learner_id', t.lid, 'name', t.nm, 'reasons', to_jsonb(t.reasons))), '[]'::jsonb) into v_unusual from (
    select e->>'learner_id' as lid, trim(concat(e->>'first_name', ' ', e->>'last_name')) as nm,
           array_remove(array[
             case when v_st.sd > 0 and abs((e->>'percentage')::numeric - v_st.mean_pct) > 2 * v_st.sd then 'far_from_class_average' end,
             case when (e->>'percentage')::numeric >= 50
                   and exists (select 1 from jsonb_array_elements(e->'subject_details') d where (d->>'total')::numeric = 0) then 'zero_in_a_subject' end,
             case when (e->>'percentage')::numeric < 50
                   and exists (select 1 from jsonb_array_elements(e->'subject_details') d where (d->>'percentage')::numeric >= 100) then 'full_marks_with_low_overall' end
           ], null) as reasons
      from jsonb_array_elements(v_data->'learners') e) t
   where cardinality(t.reasons) > 0;

  return jsonb_build_object(
    'run', jsonb_build_object('id', v_run.id, 'state', v_run.state, 'version_no', v_rep.version_no, 'report_id', v_rep.id),
    'class', v_gname, 'term', v_data->>'term_name', 'session', v_data->>'session_name',
    'students', v_st.n, 'class_average_percentage', v_st.avg_pct, 'class_average_score', v_st.avg_avg,
    'highest_total', v_st.hi, 'lowest_total', v_st.lo,
    'incomplete_students', coalesce((select (b->>'students')::int from jsonb_array_elements(v_val->'blocking') b where b->>'code' = 'missing_scores'), 0),
    'subjects', v_subjects, 'unusual', v_unusual, 'validation', v_val,
    'approval', (select to_jsonb(x) from (select decided_by, decided_at, acted_as from public.result_approvals
                  where run_id = p_run and decision = 'approved' and voided_at is null order by decided_at desc limit 1) x),
    'publication', (select jsonb_build_object('publication_id', id, 'published_at', published_at, 'version_no', version_no, 'student_count', student_count)
                      from public.result_publications where run_id = p_run and is_current));
end $$;

-- ---------------------------------------------------------------- score freeze, void and administrator block
create or replace function public.rw_scores_check(p_subject uuid, p_term uuid, p_api boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_group uuid; v_org uuid; v_run public.result_runs%rowtype; v_uid uuid := auth.uid(); v_role text;
  v_allowed boolean;
begin
  if pg_trigger_depth() = 0 then raise exception 'Not callable directly' using errcode = '42501'; end if;
  select s.group_id, s.organization_id into v_group, v_org from public.subjects s where s.id = p_subject;
  if v_group is null then return; end if;
  select * into v_run from public.result_runs where organization_id = v_org and group_id = v_group and term_id = p_term;
  if not found then return; end if;
  if not coalesce((select s.v2_enabled from public.result_workflow_settings s where s.organization_id = v_org), false) then return; end if;

  if p_api then
    select role::text into v_role from public.users where id = v_uid;
    if v_role in ('admin', 'school_admin') then
      v_allowed := exists (select 1 from public.teacher_assignments ta
                            where ta.teacher_id = v_uid and coalesce(ta.is_active, true)
                              and ((ta.class_id = v_group and ta.role = 'class_teacher') or ta.subject_id = p_subject))
                   or exists (select 1 from public.groups g where g.id = v_group and g.instructor_id = v_uid)
                   or exists (select 1 from public.subjects s where s.id = p_subject and (s.instructor_id = v_uid or s.teacher_id = v_uid));
      if not v_allowed then
        raise exception 'Administrators cannot enter or change scores; this is the responsibility of the assigned teacher' using errcode = '42501';
      end if;
    end if;
    if v_run.state in ('awaiting_approval', 'approved') then
      raise exception 'These results have been submitted; ask the approver to return them for correction before changing scores' using errcode = '42501';
    end if;
    if v_run.state in ('published', 'correction_requested', 'correction_authorised') then
      raise exception 'These results are published and locked; changes follow the correction process' using errcode = '42501';
    end if;
    if v_run.state = 'generated' then
      perform public.rw_invalidate_run(v_run.id, 'A score changed after the results were generated', v_uid);
    end if;
  else
    if v_run.state in ('published', 'correction_requested', 'correction_authorised') and not public.is_super_admin() then
      raise exception 'These results are published and locked; changes follow the correction process' using errcode = '42501';
    end if;
    if v_run.state in ('generated', 'awaiting_approval', 'approved') then
      perform public.rw_invalidate_run(v_run.id, 'A score changed outside the normal screens', null);
    end if;
  end if;
end $$;

create or replace function public.rw_scores_trigger() returns trigger
language plpgsql as $$
declare v_subject uuid; v_term uuid; v_changed boolean;
begin
  if tg_op = 'DELETE' then
    v_subject := old.subject_id; v_term := old.term_id; v_changed := true;
  elsif tg_op = 'INSERT' then
    v_subject := new.subject_id; v_term := new.term_id; v_changed := true;
  else
    v_subject := new.subject_id; v_term := new.term_id; v_changed := new.score is distinct from old.score;
  end if;
  if v_term is not null and v_changed then
    perform public.rw_scores_check(v_subject, v_term, current_user in ('authenticated', 'anon'));
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists trg_scores_c_results_workflow on public.scores;
create trigger trg_scores_c_results_workflow before insert or update or delete on public.scores
  for each row execute function public.rw_scores_trigger();

-- ---------------------------------------------------------------- report lockdown for workflow schools
create or replace function public.rw_reports_guard() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_super_admin() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.organization_id is not null and new.type::text = 'broadsheet'
       and coalesce(new.report_data->>'preview', 'false') <> 'true' and public.rw_v2_enabled(new.organization_id) then
      raise exception 'Results for this school are generated through the results workflow' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.run_id is not null then
    raise exception 'This result belongs to the results workflow; use the workflow actions' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists trg_report_guard_v3_workflow on public.reports;
create trigger trg_report_guard_v3_workflow before insert or update or delete on public.reports
  for each row execute function public.rw_reports_guard();

-- ---------------------------------------------------------------- legacy publish automation: skip workflow reports
do $p$
declare d text; o text;
begin
  select pg_get_functiondef('public.trg_report_published_event'::regproc) into o;
  if o like '%new.run_id is null%' then return; end if;
  d := replace(o, 'and new.term_id is not null', 'and new.run_id is null and new.term_id is not null');
  if d = o then raise exception 'trg_report_published_event pattern not found; nothing changed'; end if;
  execute d;
end $p$;

-- ---------------------------------------------------------------- privileges
revoke all on function
  public.rw_publish(uuid), public.rw_request_correction(uuid, text), public.rw_decide_correction(uuid, boolean, text),
  public.rw_reopen_for_correction(uuid), public.rw_update_remarks(uuid, uuid, text, text), public.rw_review_summary(uuid),
  public.rw_scores_check(uuid, uuid, boolean)
  from public, anon;
grant execute on function
  public.rw_publish(uuid), public.rw_request_correction(uuid, text), public.rw_decide_correction(uuid, boolean, text),
  public.rw_reopen_for_correction(uuid), public.rw_update_remarks(uuid, uuid, text, text), public.rw_review_summary(uuid),
  public.rw_scores_check(uuid, uuid, boolean)
  to authenticated, service_role;

commit;
