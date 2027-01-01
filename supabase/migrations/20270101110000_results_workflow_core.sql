-- Results governance, part 2: generation, validation, submission, return and approval.
-- Every transition is a server function that checks the caller's school, role or designation and the run's current
-- state, and writes the audit trail in the same transaction. Nothing calls these yet, and a school only uses them once
-- its workflow switch is on.
begin;

-- ---------------------------------------------------------------- internal helpers (not callable by users)
create or replace function public.rw_content_hash(p_data jsonb) returns text
language sql immutable as $$
  select encode(sha256(convert_to((p_data - 'generated_at')::text, 'UTF8')), 'hex');
$$;

create or replace function public.rw_grade(p_pct numeric, p_bands jsonb) returns jsonb
language plpgsql immutable as $$
declare b jsonb;
begin
  for b in select * from jsonb_array_elements(p_bands) loop
    if p_pct >= (b->>'min')::numeric and p_pct <= (b->>'max')::numeric then
      return jsonb_build_object('grade', b->>'grade', 'remark', coalesce(b->>'remark', ''));
    end if;
  end loop;
  return jsonb_build_object('grade', 'F', 'remark', 'Fail');
end $$;

create or replace function public.rw_users_with(p_org uuid, p_capacity text) returns uuid[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct x.uid), '{}'::uuid[]) from (
    select d.user_id as uid
      from public.result_role_designations d
      join public.users u on u.id = d.user_id and u.organization_id = p_org and coalesce(u.is_active, true)
     where d.organization_id = p_org and d.capacity = p_capacity and d.revoked_at is null
    union
    select u.id from public.users u
     where p_capacity = 'publisher' and u.organization_id = p_org and coalesce(u.is_active, true)
       and u.role::text in ('admin', 'school_admin')
  ) x;
$$;

create or replace function public.rw_class_teachers(p_group uuid) returns uuid[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct ta.teacher_id), '{}'::uuid[])
    from public.teacher_assignments ta
   where ta.class_id = p_group and ta.role = 'class_teacher' and coalesce(ta.is_active, true);
$$;

create or replace function public.rw_caps(p_org uuid, p_user uuid, p_group uuid default null) returns text[]
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text[] := '{}'; v_role text; c text;
begin
  select u.role::text into v_role from public.users u where u.id = p_user;
  if v_role is not null then r := r || ('role:' || v_role); end if;
  if p_group is not null and exists (select 1 from public.teacher_assignments ta
       where ta.teacher_id = p_user and ta.class_id = p_group and ta.role = 'class_teacher' and coalesce(ta.is_active, true)) then
    r := array_append(r, 'class_teacher'::text);
  end if;
  foreach c in array array['approver', 'publisher', 'oversight'] loop
    if public.rw_has_capacity(p_org, p_user, c) then r := r || c; end if;
  end loop;
  return r;
end $$;

create or replace function public.rw_log(p_org uuid, p_run uuid, p_report uuid, p_type text, p_from text, p_to text,
                                         p_actor uuid, p_as text[], p_detail jsonb) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.result_workflow_events (organization_id, run_id, report_id, event_type, from_state, to_state, actor_id, acted_as, detail)
  values (p_org, p_run, p_report, p_type, p_from, p_to, p_actor, coalesce(p_as, '{}'), coalesce(p_detail, '{}'::jsonb));
$$;

create or replace function public.rw_notify(p_org uuid, p_users uuid[], p_type text, p_title text, p_body text,
                                            p_report uuid, p_meta jsonb) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.notifications (user_id, organization_id, type, title, body, report_id, metadata)
  select distinct u, p_org, p_type, p_title, p_body, p_report, coalesce(p_meta, '{}'::jsonb)
    from unnest(p_users) as u where u is not null;
$$;

-- Same calculation the app used (totals, averages, grades, ranks, shape of the data), now done in the database.
create or replace function public.rw_compute_report_data(p_org uuid, p_group uuid, p_term uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_bands jsonb; v_term_name text; v_session_name text;
  v_subj jsonb := '[]'::jsonb; v_entries jsonb := '[]'::jsonb; v_final jsonb; v_subjects_out jsonb;
  s record; l record; sj jsonb; cj jsonb;
  v_comps jsonb; v_max numeric; v_n int; v_n_comps int := 0; v_missing text;
  v_n_learners int; v_n_subjects int;
  v_details jsonb; v_totals jsonb; v_cscores jsonb;
  v_overall numeric; v_overall_max numeric; v_total numeric; v_score numeric; v_pct numeric; v_g jsonb; v_avg numeric; v_opct numeric;
begin
  select coalesce(jsonb_agg(jsonb_build_object('min', g.min_score, 'max', g.max_score, 'grade', g.grade_letter, 'remark', coalesce(g.remark, ''))
                           order by g.min_score desc), '[]'::jsonb)
    into v_bands from public.grading_systems g where g.organization_id = p_org and coalesce(g.is_active, true);
  if jsonb_array_length(v_bands) = 0 then
    v_bands := '[{"min":70,"max":100,"grade":"A","remark":"Excellent"},{"min":60,"max":69,"grade":"B","remark":"Very Good"},
                 {"min":50,"max":59,"grade":"C","remark":"Good"},{"min":45,"max":49,"grade":"D","remark":"Pass"},
                 {"min":40,"max":44,"grade":"E","remark":"Below Pass"},{"min":0,"max":39,"grade":"F","remark":"Fail"}]'::jsonb;
  end if;

  select t.name, a.name into v_term_name, v_session_name
    from public.terms t left join public.academic_sessions a on a.id = t.session_id where t.id = p_term;

  select count(*) into v_n_learners from public.learners where group_id = p_group and is_active = true;
  if v_n_learners = 0 then raise exception 'no_learners'; end if;

  for s in select id, name, code, template_id from public.subjects where group_id = p_group and is_active = true order by name loop
    select coalesce(jsonb_agg(jsonb_build_object('id', ac.id, 'name', ac.name, 'max_score', ac.max_score) order by ac.sequence), '[]'::jsonb),
           coalesce(sum(ac.max_score), 0), count(*)
      into v_comps, v_max, v_n
      from public.assessment_components ac where ac.template_id = s.template_id;
    if s.template_id is null then v_missing := concat_ws(', ', v_missing, s.name); end if;
    v_n_comps := v_n_comps + v_n;
    v_subj := v_subj || jsonb_build_array(jsonb_build_object(
      'id', s.id, 'name', s.name, 'code', s.code, 'template_id', s.template_id,
      'comps', v_comps, 'max_score', case when v_n > 0 then v_max else 100 end));
  end loop;
  v_n_subjects := jsonb_array_length(v_subj);
  if v_n_subjects = 0 then raise exception 'no_subjects'; end if;
  if v_missing is not null then raise exception 'no_templates:%', v_missing; end if;
  if v_n_comps = 0 then raise exception 'no_components'; end if;

  for l in select id, first_name, last_name, admission_number from public.learners
            where group_id = p_group and is_active = true order by last_name loop
    v_details := '[]'::jsonb; v_totals := '{}'::jsonb; v_overall := 0; v_overall_max := 0;
    for sj in select * from jsonb_array_elements(v_subj) loop
      select coalesce(sum(sc.score), 0) into v_total from public.scores sc
       where sc.learner_id = l.id and sc.subject_id = (sj->>'id')::uuid and sc.term_id = p_term;
      v_cscores := '[]'::jsonb;
      for cj in select * from jsonb_array_elements(sj->'comps') loop
        v_score := null;
        select sc.score into v_score from public.scores sc
         where sc.learner_id = l.id and sc.subject_id = (sj->>'id')::uuid
           and sc.component_id = (cj->>'id')::uuid and sc.term_id = p_term;
        v_score := coalesce(v_score, 0);
        v_cscores := v_cscores || jsonb_build_array(jsonb_build_object(
          'name', cj->>'name', 'score', v_score, 'max_score', (cj->>'max_score')::numeric, 'weight', (cj->>'max_score')::numeric,
          'percentage', case when (cj->>'max_score')::numeric > 0 then round(v_score / (cj->>'max_score')::numeric * 100, 1) else 0 end,
          'position', null, 'teacher_comment', null));
      end loop;
      v_max := (sj->>'max_score')::numeric;
      v_pct := case when v_max > 0 then v_total / v_max * 100 else 0 end;
      v_g := public.rw_grade(v_pct, v_bands);
      v_details := v_details || jsonb_build_array(jsonb_build_object(
        'subject_id', sj->>'id', 'subject_name', sj->>'name', 'total', v_total, 'max_score', v_max,
        'percentage', round(v_pct, 1), 'grade', v_g->>'grade', 'remark', v_g->>'remark', 'component_scores', v_cscores));
      v_totals := v_totals || jsonb_build_object(sj->>'id', v_total);
      v_overall := v_overall + v_total;
      v_overall_max := v_overall_max + v_max;
    end loop;
    v_avg := v_overall / v_n_subjects;
    v_opct := case when v_overall_max > 0 then v_overall / v_overall_max * 100 else 0 end;
    v_g := public.rw_grade(v_opct, v_bands);
    v_entries := v_entries || jsonb_build_array(jsonb_build_object(
      'learner_id', l.id, 'first_name', l.first_name, 'last_name', l.last_name, 'admission_number', l.admission_number,
      'subject_totals', v_totals, 'subject_details', v_details, 'overall_total', v_overall,
      'average', round(v_avg, 1), 'percentage', round(v_opct, 1),
      'grade', v_g->>'grade', 'remark', v_g->>'remark', 'position', 0));
  end loop;

  select jsonb_agg(e.val || jsonb_build_object('position', e.pos) order by e.pos, e.ord) into v_final
    from (select x.val, x.ord, rank() over (order by (x.val->>'overall_total')::numeric desc) as pos
            from jsonb_array_elements(v_entries) with ordinality as x(val, ord)) e;

  select jsonb_agg(jsonb_build_object('id', x.val->>'id', 'name', x.val->>'name', 'code', x.val->'code', 'template_id', x.val->'template_id') order by x.ord)
    into v_subjects_out from jsonb_array_elements(v_subj) with ordinality as x(val, ord);

  return jsonb_build_object(
    'learners', v_final, 'preview', false, 'subjects', v_subjects_out, 'grading_system', v_bands,
    'generated_at', to_jsonb(now()), 'term_name', coalesce(v_term_name, ''), 'session_name', coalesce(v_session_name, ''),
    'summary', jsonb_build_object('total_learners', v_n_learners, 'total_subjects', v_n_subjects));
end $$;

-- Checks a class can be generated / submitted. Blocking issues stop the teacher; warnings are shown only.
create or replace function public.rw_validate_internal(p_org uuid, p_group uuid, p_term uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_block jsonb := '[]'::jsonb; v_warn jsonb := '[]'::jsonb;
  n int; k int; names text;
begin
  select count(*) into n from public.learners where group_id = p_group and is_active = true;
  if n = 0 then v_block := v_block || jsonb_build_array(jsonb_build_object('code', 'no_learners', 'count', 0)); end if;

  select count(*) into n from public.subjects where group_id = p_group and is_active = true;
  if n = 0 then v_block := v_block || jsonb_build_array(jsonb_build_object('code', 'no_subjects', 'count', 0)); end if;

  select count(*), string_agg(name, ', ' order by name) into n, names
    from public.subjects where group_id = p_group and is_active = true and template_id is null;
  if n > 0 then v_block := v_block || jsonb_build_array(jsonb_build_object('code', 'no_templates', 'count', n, 'names', names)); end if;

  select count(*), count(distinct mm.lid), string_agg(distinct mm.sname, ', ') into n, k, names from (
    select l.id as lid, s.name as sname
      from public.learners l
      join public.subjects s on s.group_id = l.group_id and s.is_active = true
      join public.assessment_components c on c.template_id = s.template_id
     where l.group_id = p_group and l.is_active = true
       and not exists (select 1 from public.scores sc
                        where sc.learner_id = l.id and sc.subject_id = s.id and sc.component_id = c.id
                          and sc.term_id = p_term and sc.score is not null)) mm;
  if n > 0 then
    v_block := v_block || jsonb_build_array(jsonb_build_object('code', 'missing_scores', 'count', n, 'students', k, 'subjects', names));
  end if;

  select count(*), string_agg(distinct s.name, ', ') into n, names
    from public.scores sc
    join public.learners l on l.id = sc.learner_id and l.group_id = p_group and l.is_active = true
    join public.assessment_components c on c.id = sc.component_id
    join public.subjects s on s.id = sc.subject_id
   where sc.term_id = p_term and sc.score > c.max_score;
  if n > 0 then v_block := v_block || jsonb_build_array(jsonb_build_object('code', 'score_above_maximum', 'count', n, 'subjects', names)); end if;

  select count(*) into n from public.learners l
   where l.group_id = p_group and l.is_active = true
     and not exists (select 1 from public.attendance_summary a where a.learner_id = l.id and a.term_id = p_term);
  if n > 0 then v_block := v_block || jsonb_build_array(jsonb_build_object('code', 'no_attendance', 'count', n)); end if;

  if public.org_has_feature(p_org, 'affective_psychomotor') then
    select count(*) into n from public.learners l
     where l.group_id = p_group and l.is_active = true
       and not exists (select 1 from public.domain_ratings r where r.learner_id = l.id and r.term_id = p_term and r.domain_type = 'affective');
    if n > 0 then v_block := v_block || jsonb_build_array(jsonb_build_object('code', 'no_affective', 'count', n)); end if;
    select count(*) into n from public.learners l
     where l.group_id = p_group and l.is_active = true
       and not exists (select 1 from public.domain_ratings r where r.learner_id = l.id and r.term_id = p_term and r.domain_type = 'psychomotor');
    if n > 0 then v_block := v_block || jsonb_build_array(jsonb_build_object('code', 'no_psychomotor', 'count', n)); end if;
  end if;

  return jsonb_build_object('ok', jsonb_array_length(v_block) = 0, 'blocking', v_block, 'warnings', v_warn, 'term_id', p_term);
end $$;

-- Voids an approval and sends the run back to scores collection when academic data changes (used by score triggers).
create or replace function public.rw_invalidate_run(p_run uuid, p_reason text, p_actor uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_run public.result_runs%rowtype; v_was text; v_gname text;
begin
  select * into v_run from public.result_runs where id = p_run for update;
  if not found or v_run.state not in ('generated', 'awaiting_approval', 'approved') then return; end if;
  v_was := v_run.state;

  if v_was in ('awaiting_approval', 'approved') then
    update public.result_approvals
       set voided_at = now(), voided_by = p_actor, voided_reason = p_reason
     where run_id = p_run and decision = 'approved' and voided_at is null;
    update public.reports
       set report_status = 'draft', approved_by = null, approved_at = null, submitted_by = null, submitted_at = null
     where id = v_run.current_report_id and report_status in ('submitted', 'approved');
  end if;

  update public.result_runs set state = 'scores_open', state_changed_at = now(), updated_at = now() where id = p_run;
  perform public.rw_log(v_run.organization_id, p_run, v_run.current_report_id,
    case when v_was = 'generated' then 'results_stale' else 'approval_voided' end, v_was, 'scores_open',
    p_actor, case when p_actor is null then '{}'::text[] else public.rw_caps(v_run.organization_id, p_actor, v_run.group_id) end,
    jsonb_build_object('reason', p_reason));
  if v_was in ('awaiting_approval', 'approved') then
    select name into v_gname from public.groups where id = v_run.group_id;
    perform public.rw_notify(v_run.organization_id,
      public.rw_class_teachers(v_run.group_id) || public.rw_users_with(v_run.organization_id, 'approver'),
      'result_approval_voided', 'Results need to be generated again',
      format('%s: a score changed, so the earlier submission was withdrawn and must be generated and approved again.', coalesce(v_gname, 'A class')),
      v_run.current_report_id, jsonb_build_object('run_id', p_run, 'link', '/reports'));
  end if;
end $$;

-- ---------------------------------------------------------------- settings and designations
create or replace function public.rw_designate(p_user uuid, p_capacity text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_org uuid; v_role text; v_target_role text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id, role::text into v_org, v_role from public.users where id = v_uid;
  if v_org is null or v_role not in ('admin', 'school_admin', 'proprietor') then
    raise exception 'Only a school administrator can change the results workflow settings' using errcode = '42501';
  end if;
  if p_capacity not in ('approver', 'publisher', 'oversight') then raise exception 'Unknown capacity'; end if;
  select role::text into v_target_role from public.users
   where id = p_user and organization_id = v_org and coalesce(is_active, true);
  if not found then raise exception 'That user is not an active member of your school'; end if;

  insert into public.result_role_designations (organization_id, user_id, capacity, assigned_by, note)
  values (v_org, p_user, p_capacity, v_uid, p_note)
  on conflict (organization_id, user_id, capacity) where revoked_at is null do nothing;

  perform public.rw_log(v_org, null, null, 'designation_added', null, null, v_uid, public.rw_caps(v_org, v_uid),
    jsonb_build_object('user_id', p_user, 'capacity', p_capacity, 'target_role', v_target_role,
                       'dual_role', v_target_role in ('admin', 'school_admin') and p_capacity = 'approver'));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rw_revoke_designation(p_user uuid, p_capacity text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_org uuid; v_role text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id, role::text into v_org, v_role from public.users where id = v_uid;
  if v_org is null or v_role not in ('admin', 'school_admin', 'proprietor') then
    raise exception 'Only a school administrator can change the results workflow settings' using errcode = '42501';
  end if;
  update public.result_role_designations set revoked_at = now(), revoked_by = v_uid
   where organization_id = v_org and user_id = p_user and capacity = p_capacity and revoked_at is null;
  if p_capacity = 'approver' and public.rw_v2_enabled(v_org)
     and coalesce(array_length(public.rw_users_with(v_org, 'approver'), 1), 0) = 0 then
    raise exception 'The workflow needs at least one results approver';
  end if;
  perform public.rw_log(v_org, null, null, 'designation_revoked', null, null, v_uid, public.rw_caps(v_org, v_uid),
    jsonb_build_object('user_id', p_user, 'capacity', p_capacity));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rw_enable_for_school(p_enable boolean, p_require_separate_publisher boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_org uuid; v_role text; v_principal uuid;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id, role::text into v_org, v_role from public.users where id = v_uid;
  if v_org is null or v_role not in ('admin', 'school_admin', 'proprietor') then
    raise exception 'Only a school administrator can change the results workflow settings' using errcode = '42501';
  end if;
  if not exists (select 1 from public.organizations where id = v_org and type::text = 'school') then
    raise exception 'The results workflow is available to schools only';
  end if;

  if p_enable then
    insert into public.result_role_designations (organization_id, user_id, capacity, assigned_by, note)
    select v_org, u.id, 'approver', v_uid, 'Designated from the principal role when the workflow was switched on'
      from public.users u where u.organization_id = v_org and u.role::text = 'principal' and coalesce(u.is_active, true)
    on conflict (organization_id, user_id, capacity) where revoked_at is null do nothing;
    select principal_id into v_principal from public.organizations where id = v_org;
    if v_principal is not null and exists (select 1 from public.users where id = v_principal and organization_id = v_org and coalesce(is_active, true)) then
      insert into public.result_role_designations (organization_id, user_id, capacity, assigned_by, note)
      values (v_org, v_principal, 'approver', v_uid, 'Designated from the school principal setting')
      on conflict (organization_id, user_id, capacity) where revoked_at is null do nothing;
    end if;
    if coalesce(array_length(public.rw_users_with(v_org, 'approver'), 1), 0) = 0 then
      raise exception 'Designate at least one results approver (principal, proprietor or an assigned administrator) before switching the workflow on';
    end if;
  end if;

  insert into public.result_workflow_settings (organization_id, v2_enabled, require_separate_publisher, enabled_at, enabled_by)
  values (v_org, p_enable, coalesce(p_require_separate_publisher, false), case when p_enable then now() end, case when p_enable then v_uid end)
  on conflict (organization_id) do update
     set v2_enabled = excluded.v2_enabled, require_separate_publisher = excluded.require_separate_publisher,
         enabled_at = case when excluded.v2_enabled then now() else result_workflow_settings.enabled_at end,
         enabled_by = case when excluded.v2_enabled then v_uid else result_workflow_settings.enabled_by end,
         updated_at = now();

  perform public.rw_log(v_org, null, null, case when p_enable then 'workflow_enabled' else 'workflow_disabled' end, null, null,
    v_uid, public.rw_caps(v_org, v_uid), jsonb_build_object('require_separate_publisher', coalesce(p_require_separate_publisher, false)));
  return jsonb_build_object('ok', true, 'enabled', p_enable);
end $$;

-- ---------------------------------------------------------------- validation, generation, submission
create or replace function public.rw_validate_run(p_group uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_org uuid; v_gorg uuid; v_campus uuid; v_term uuid;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select organization_id, campus_id into v_gorg, v_campus from public.groups where id = p_group;
  if v_gorg is null or v_gorg is distinct from v_org then raise exception 'Class not found'; end if;
  if not (public.rw_is_class_teacher(v_uid, p_group) or public.rw_can_view_org_history(v_org)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_term := public.resolve_current_term(v_campus);
  if v_term is null then raise exception 'no_term_inst'; end if;
  return public.rw_validate_internal(v_org, p_group, v_term);
end $$;

create or replace function public.rw_generate(p_group uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_org uuid; v_gorg uuid; v_campus uuid; v_term uuid; v_session uuid; v_tstatus text;
  v_run public.result_runs%rowtype; v_val jsonb; v_data jsonb; v_hash text; v_ver int; v_rep uuid; v_remarks jsonb := '{}'::jsonb;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select organization_id, campus_id into v_gorg, v_campus from public.groups where id = p_group;
  if v_gorg is null or v_gorg is distinct from v_org then raise exception 'Class not found'; end if;
  if not public.rw_v2_enabled(v_org) then raise exception 'The results workflow is not enabled for this school'; end if;
  if not public.rw_is_class_teacher(v_uid, p_group) then
    raise exception 'Only the class teacher of this class can do this' using errcode = '42501';
  end if;

  v_term := public.resolve_current_term(v_campus);
  if v_term is null then raise exception 'no_term_inst'; end if;
  select session_id, status into v_session, v_tstatus from public.terms where id = v_term;
  if v_tstatus in ('closed', 'archived') then raise exception 'This term has been closed'; end if;
  if not public.report_generation_allowed(v_org, p_group, v_term) then
    raise exception 'payment_required' using errcode = '42501';
  end if;

  insert into public.result_runs (organization_id, group_id, term_id, session_id, request_id)
  values (v_org, p_group, v_term, v_session,
          (select r.id from public.result_generation_requests r where r.organization_id = v_org and r.group_id = p_group and r.term_id = v_term limit 1))
  on conflict (organization_id, group_id, term_id) do nothing;
  select * into v_run from public.result_runs where organization_id = v_org and group_id = p_group and term_id = v_term for update;
  if v_run.state not in ('scores_open', 'generated', 'returned', 'reopened') then
    raise exception 'invalid_state:%', v_run.state;
  end if;

  v_val := public.rw_validate_internal(v_org, p_group, v_term);
  if not (v_val->>'ok')::boolean then
    return jsonb_build_object('ok', false, 'blocking', v_val->'blocking', 'warnings', v_val->'warnings');
  end if;

  v_data := public.rw_compute_report_data(v_org, p_group, v_term);
  v_hash := public.rw_content_hash(v_data);
  v_ver := v_run.version_no + 1;

  if v_run.current_report_id is not null then
    select coalesce(student_remarks, '{}'::jsonb) into v_remarks from public.reports where id = v_run.current_report_id;
    if v_run.current_report_id is distinct from v_run.published_report_id then
      update public.reports set report_status = 'archived' where id = v_run.current_report_id and report_status <> 'published';
    end if;
  elsif v_run.published_report_id is not null then
    select coalesce(student_remarks, '{}'::jsonb) into v_remarks from public.reports where id = v_run.published_report_id;
  end if;

  insert into public.reports (organization_id, group_id, term_id, session_id, type, status, report_status, completed_at, filters,
                              created_by, report_data, student_remarks, run_id, version_no, content_hash)
  values (v_org, p_group, v_term, v_session, 'broadsheet', 'ready', 'draft', now(), '{}'::jsonb,
          v_uid, v_data, v_remarks, v_run.id, v_ver, v_hash)
  returning id into v_rep;

  update public.result_runs
     set state = 'generated', current_report_id = v_rep, version_no = v_ver, session_id = coalesce(session_id, v_session),
         state_changed_at = now(), updated_at = now()
   where id = v_run.id;

  perform public.rw_log(v_org, v_run.id, v_rep, 'generated', v_run.state, 'generated', v_uid, public.rw_caps(v_org, v_uid, p_group),
    jsonb_build_object('version_no', v_ver, 'content_hash', v_hash, 'learners', v_data->'summary'->'total_learners'));
  return jsonb_build_object('ok', true, 'run_id', v_run.id, 'report_id', v_rep, 'version_no', v_ver,
                            'content_hash', v_hash, 'warnings', v_val->'warnings');
end $$;

create or replace function public.rw_submit(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_org uuid; v_run public.result_runs%rowtype; v_rep public.reports%rowtype;
  v_val jsonb; v_now_hash text; v_gname text; v_tname text; v_uname text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id, name into v_org, v_uname from public.users where id = v_uid;
  select * into v_run from public.result_runs where id = p_run for update;
  if not found or v_run.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  if not public.rw_is_class_teacher(v_uid, v_run.group_id) then
    raise exception 'Only the class teacher of this class can do this' using errcode = '42501';
  end if;
  if v_run.state <> 'generated' then raise exception 'invalid_state:%', v_run.state; end if;

  v_val := public.rw_validate_internal(v_org, v_run.group_id, v_run.term_id);
  if not (v_val->>'ok')::boolean then
    return jsonb_build_object('ok', false, 'blocking', v_val->'blocking', 'warnings', v_val->'warnings');
  end if;

  select * into v_rep from public.reports where id = v_run.current_report_id for update;
  v_now_hash := public.rw_content_hash(public.rw_compute_report_data(v_org, v_run.group_id, v_run.term_id));
  if v_now_hash is distinct from v_rep.content_hash then raise exception 'stale_results'; end if;

  update public.reports set report_status = 'submitted', submitted_by = v_uid, submitted_at = now() where id = v_rep.id;
  update public.result_runs set state = 'awaiting_approval', state_changed_at = now(), updated_at = now() where id = p_run;

  perform public.rw_log(v_org, p_run, v_rep.id, 'submitted', 'generated', 'awaiting_approval', v_uid,
    public.rw_caps(v_org, v_uid, v_run.group_id), jsonb_build_object('version_no', v_rep.version_no, 'content_hash', v_rep.content_hash));
  select g.name, t.name into v_gname, v_tname from public.groups g, public.terms t where g.id = v_run.group_id and t.id = v_run.term_id;
  perform public.rw_notify(v_org, public.rw_users_with(v_org, 'approver'), 'result_submitted', 'Results submitted for approval',
    format('%s results for %s were submitted by %s.', coalesce(v_gname, 'A class'), coalesce(v_tname, 'the term'), coalesce(v_uname, 'the class teacher')),
    v_rep.id, jsonb_build_object('run_id', p_run, 'link', '/reports'));
  return jsonb_build_object('ok', true, 'state', 'awaiting_approval');
end $$;

-- ---------------------------------------------------------------- approval and return
create or replace function public.rw_return(p_run uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_org uuid; v_run public.result_runs%rowtype; v_rep public.reports%rowtype; v_gname text;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select * into v_run from public.result_runs where id = p_run for update;
  if not found or v_run.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  if not public.rw_has_capacity(v_org, v_uid, 'approver') then
    raise exception 'Only a designated results approver can do this' using errcode = '42501';
  end if;
  if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'A reason is required to return results'; end if;
  if v_run.state not in ('awaiting_approval', 'approved') then raise exception 'invalid_state:%', v_run.state; end if;

  select * into v_rep from public.reports where id = v_run.current_report_id for update;
  update public.result_approvals
     set voided_at = now(), voided_by = v_uid, voided_reason = 'Returned: ' || btrim(p_reason)
   where run_id = p_run and decision = 'approved' and voided_at is null;
  insert into public.result_approvals (organization_id, run_id, report_id, version_no, content_hash, decision, reason, decided_by, acted_as)
  values (v_org, p_run, v_rep.id, v_rep.version_no, v_rep.content_hash, 'returned', btrim(p_reason), v_uid,
          public.rw_caps(v_org, v_uid, v_run.group_id));
  update public.reports set report_status = 'draft', approved_by = null, approved_at = null, submitted_by = null, submitted_at = null
   where id = v_rep.id;
  update public.result_runs set state = 'returned', state_changed_at = now(), updated_at = now() where id = p_run;

  perform public.rw_log(v_org, p_run, v_rep.id, 'returned', v_run.state, 'returned', v_uid, public.rw_caps(v_org, v_uid, v_run.group_id),
    jsonb_build_object('reason', btrim(p_reason), 'version_no', v_rep.version_no));
  select name into v_gname from public.groups where id = v_run.group_id;
  perform public.rw_notify(v_org, public.rw_class_teachers(v_run.group_id), 'result_returned', 'Results returned for correction',
    format('%s results were returned: %s', coalesce(v_gname, 'A class'), btrim(p_reason)), v_rep.id,
    jsonb_build_object('run_id', p_run, 'reason', btrim(p_reason), 'link', '/reports'));
  return jsonb_build_object('ok', true, 'state', 'returned');
end $$;

create or replace function public.rw_approve(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid(); v_org uuid; v_run public.result_runs%rowtype; v_rep public.reports%rowtype;
  v_now_hash text; v_gname text; v_self boolean;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid;
  select * into v_run from public.result_runs where id = p_run for update;
  if not found or v_run.organization_id is distinct from v_org then raise exception 'Not found'; end if;
  if not public.rw_has_capacity(v_org, v_uid, 'approver') then
    raise exception 'Only a designated results approver can do this' using errcode = '42501';
  end if;
  if v_run.state <> 'awaiting_approval' then raise exception 'invalid_state:%', v_run.state; end if;

  select * into v_rep from public.reports where id = v_run.current_report_id for update;
  v_now_hash := public.rw_content_hash(public.rw_compute_report_data(v_org, v_run.group_id, v_run.term_id));
  if v_now_hash is distinct from v_rep.content_hash then raise exception 'stale_results'; end if;
  v_self := v_rep.submitted_by is not distinct from v_uid;

  insert into public.result_approvals (organization_id, run_id, report_id, version_no, content_hash, decision, decided_by, acted_as)
  values (v_org, p_run, v_rep.id, v_rep.version_no, v_rep.content_hash, 'approved', v_uid, public.rw_caps(v_org, v_uid, v_run.group_id));
  update public.reports set report_status = 'approved', approved_by = v_uid, approved_at = now() where id = v_rep.id;
  update public.result_runs set state = 'approved', state_changed_at = now(), updated_at = now() where id = p_run;

  perform public.rw_log(v_org, p_run, v_rep.id, 'approved', 'awaiting_approval', 'approved', v_uid, public.rw_caps(v_org, v_uid, v_run.group_id),
    jsonb_build_object('version_no', v_rep.version_no, 'content_hash', v_rep.content_hash, 'self_approval', v_self));
  select name into v_gname from public.groups where id = v_run.group_id;
  perform public.rw_notify(v_org, public.rw_users_with(v_org, 'publisher') || public.rw_class_teachers(v_run.group_id),
    'result_approved', 'Results approved',
    format('%s results were approved and are ready for publication.', coalesce(v_gname, 'A class')), v_rep.id,
    jsonb_build_object('run_id', p_run, 'link', '/reports'));
  return jsonb_build_object('ok', true, 'state', 'approved', 'self_approval', v_self);
end $$;

-- ---------------------------------------------------------------- privileges
revoke all on function
  public.rw_content_hash(jsonb), public.rw_grade(numeric, jsonb), public.rw_users_with(uuid, text), public.rw_class_teachers(uuid),
  public.rw_caps(uuid, uuid, uuid), public.rw_log(uuid, uuid, uuid, text, text, text, uuid, text[], jsonb),
  public.rw_notify(uuid, uuid[], text, text, text, uuid, jsonb), public.rw_compute_report_data(uuid, uuid, uuid),
  public.rw_validate_internal(uuid, uuid, uuid), public.rw_invalidate_run(uuid, text, uuid)
  from public, anon, authenticated;

revoke all on function
  public.rw_designate(uuid, text, text), public.rw_revoke_designation(uuid, text), public.rw_enable_for_school(boolean, boolean),
  public.rw_validate_run(uuid), public.rw_generate(uuid), public.rw_submit(uuid), public.rw_return(uuid, text), public.rw_approve(uuid)
  from public, anon;
grant execute on function
  public.rw_designate(uuid, text, text), public.rw_revoke_designation(uuid, text), public.rw_enable_for_school(boolean, boolean),
  public.rw_validate_run(uuid), public.rw_generate(uuid), public.rw_submit(uuid), public.rw_return(uuid, text), public.rw_approve(uuid)
  to authenticated, service_role;

commit;
