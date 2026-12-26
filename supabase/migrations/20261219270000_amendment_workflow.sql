-- Migration 9: amendment and approval workflow (late registration, prerequisite waivers, extra units, adviser approval)
begin;

create table public.registration_policies (
  organization_id uuid primary key references public.organizations(id),
  require_adviser_approval boolean not null default true,
  exception_valid_days integer not null default 7 check (exception_valid_days between 1 and 90),
  max_extra_units integer not null default 6 check (max_extra_units between 1 and 30),
  updated_at timestamptz not null default now()
);

create table public.adviser_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  user_id uuid not null references public.users(id),
  programme_id uuid references public.programmes(id),
  level text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index adviser_assignments_uq on public.adviser_assignments
  (user_id, coalesce(programme_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(level, '')) where is_active;

create table public.registration_amendment_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  learner_id uuid not null references public.learners(id),
  term_id uuid not null references public.terms(id),
  request_type text not null check (request_type in ('late_registration','prerequisite_waiver','extra_units')),
  course_id uuid references public.tertiary_courses(id),
  extra_units integer check (extra_units is null or extra_units > 0),
  reason text not null check (length(btrim(reason)) >= 5),
  status text not null default 'pending_adviser' check (status in ('pending_adviser','pending_registry','approved','rejected','cancelled')),
  requested_by uuid,
  requested_by_self boolean not null default false,
  adviser_id uuid, adviser_decision text, adviser_note text, adviser_decided_at timestamptz,
  registry_id uuid, registry_note text, registry_decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((request_type = 'prerequisite_waiver') = (course_id is not null)),
  check ((request_type = 'extra_units') = (extra_units is not null))
);
create unique index registration_amendment_pending_uq on public.registration_amendment_requests
  (learner_id, term_id, request_type, coalesce(course_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status in ('pending_adviser','pending_registry');
create index registration_amendment_queue_idx on public.registration_amendment_requests (organization_id, status, created_at);

create table public.registration_exceptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  learner_id uuid not null references public.learners(id),
  term_id uuid not null references public.terms(id),
  kind text not null check (kind in ('window','prerequisite_waiver','extra_units')),
  course_id uuid references public.tertiary_courses(id),
  extra_units integer,
  request_id uuid references public.registration_amendment_requests(id),
  expires_at timestamptz not null,
  granted_by uuid,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index registration_exceptions_learner_idx on public.registration_exceptions (learner_id, term_id, kind);

-- helpers
create or replace function public._is_adviser_for(p_learner uuid) returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select exists (select 1 from public.adviser_assignments aa join public.tertiary_student_records r on r.learner_id = p_learner
                  where aa.user_id = auth.uid() and aa.is_active and aa.organization_id = r.organization_id
                    and (aa.programme_id is null or aa.programme_id = r.programme_id)
                    and (aa.level is null or aa.level = r.current_level)) $$;

create or replace function public._reg_window_exception(p_learner uuid, p_term uuid) returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select exists (select 1 from public.registration_exceptions e where e.learner_id = p_learner and e.term_id = p_term
                    and e.kind = 'window' and e.revoked_at is null and e.expires_at > now()) $$;

create or replace function public._reg_extra_units(p_learner uuid, p_term uuid) returns integer
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select coalesce(max(e.extra_units), 0)::int from public.registration_exceptions e where e.learner_id = p_learner and e.term_id = p_term
     and e.kind = 'extra_units' and e.revoked_at is null and e.expires_at > now() $$;

create or replace function public._prereq_waived(p_learner uuid, p_course uuid) returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select p_course is not null and exists (
    select 1 from public.registration_exceptions e
      join public.learners l on l.id = p_learner
      join public.organizations o on o.id = l.organization_id
     where e.learner_id = p_learner and e.kind = 'prerequisite_waiver' and e.course_id = p_course
       and e.term_id = o.current_term_id and e.revoked_at is null and e.expires_at > now()) $$;

create or replace function public._course_prereq_ok(p_learner uuid, p_subject uuid) returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select exists (select 1 from public.subjects s where s.id = p_subject and public._prereq_waived(p_learner, s.course_id))
  or (
    not exists (
      select 1 from public.subjects s
        join public.course_prerequisites cp on cp.course_id = s.course_id and cp.kind = 'prerequisite' and cp.is_active
       where s.id = p_subject and not public._course_requirement_met(p_learner, cp.requires_course_id))
    and not exists (
      select 1 from public.subjects s join public.subjects ps on ps.id = s.prerequisite_subject_id
       where s.id = p_subject and s.course_id is null
         and not exists (select 1 from public.course_registrations cr join public.subjects os on os.id = cr.subject_id
                          where cr.learner_id = p_learner and os.code = ps.code and cr.status = 'registered'
                            and cr.grade_outcome in ('pass','exempt')))
  ) $$;

revoke all on function public._reg_window_exception(uuid, uuid), public._reg_extra_units(uuid, uuid), public._prereq_waived(uuid, uuid),
  public._course_prereq_ok(uuid, uuid) from public, anon, authenticated;
revoke all on function public._is_adviser_for(uuid) from public, anon;
grant execute on function public._is_adviser_for(uuid) to authenticated;

-- RLS
alter table public.registration_policies enable row level security;
alter table public.adviser_assignments enable row level security;
alter table public.registration_amendment_requests enable row level security;
alter table public.registration_exceptions enable row level security;

create policy rpol_select on public.registration_policies for select using (organization_id = get_my_org_id());
create policy rpol_insert on public.registration_policies for insert
  with check (organization_id = get_my_org_id() and (get_my_role() = 'admin' or has_permission(auth.uid(), 'academic.registry_review')));
create policy rpol_update on public.registration_policies for update
  using (organization_id = get_my_org_id() and (get_my_role() = 'admin' or has_permission(auth.uid(), 'academic.registry_review')));

create policy adv_select on public.adviser_assignments for select using (organization_id = get_my_org_id());
create policy adv_insert on public.adviser_assignments for insert
  with check (organization_id = get_my_org_id() and (get_my_role() = 'admin' or has_permission(auth.uid(), 'academic.registry_review'))
    and exists (select 1 from public.users u where u.id = adviser_assignments.user_id and u.organization_id = adviser_assignments.organization_id));
create policy adv_update on public.adviser_assignments for update
  using (organization_id = get_my_org_id() and (get_my_role() = 'admin' or has_permission(auth.uid(), 'academic.registry_review')));

create policy ramend_select on public.registration_amendment_requests for select
  using (organization_id = get_my_org_id() and (get_my_role() = 'admin' or has_permission(auth.uid(), 'academic.registry_review')
         or has_permission(auth.uid(), 'students.manage') or public._is_adviser_for(learner_id)));
create policy rexc_select on public.registration_exceptions for select
  using (organization_id = get_my_org_id() and (get_my_role() = 'admin' or has_permission(auth.uid(), 'academic.registry_review')
         or has_permission(auth.uid(), 'students.manage')));

grant select on public.registration_policies, public.adviser_assignments, public.registration_amendment_requests, public.registration_exceptions to authenticated;
grant insert, update on public.registration_policies, public.adviser_assignments to authenticated;
grant all on public.registration_policies, public.adviser_assignments, public.registration_amendment_requests, public.registration_exceptions to service_role;

-- request
create function public.request_registration_amendment(p_learner_id uuid, p_type text, p_reason text,
  p_course_id uuid default null, p_extra_units integer default null) returns jsonb
language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_l record; v_self boolean; v_org uuid; v_term uuid; v_req boolean; v_maxx int; v_status text; v_id uuid;
        v_reason text := btrim(coalesce(p_reason, ''));
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select l.id, l.organization_id, l.auth_user_id into v_l from public.learners l where l.id = p_learner_id;
  if v_l.id is null then raise exception 'Student not found'; end if;
  v_org := v_l.organization_id;
  v_self := coalesce(v_l.auth_user_id = auth.uid(), false);
  if not v_self then
    if public.get_my_org_id() is distinct from v_org then raise exception 'Not authorized for this institution'; end if;
    if not (coalesce(public.get_my_role() = 'admin', false) or coalesce(public.has_permission(auth.uid(), 'students.manage'), false)
            or coalesce(public.has_permission(auth.uid(), 'academic.registry_review'), false) or public._is_adviser_for(p_learner_id)) then
      raise exception 'You do not have permission to raise a request for this student'; end if;
  end if;
  if p_type is null or p_type not in ('late_registration','prerequisite_waiver','extra_units') then
    raise exception 'Choose a valid request type'; end if;
  if length(v_reason) < 5 then raise exception 'Give a reason of at least 5 characters'; end if;
  select o.current_term_id into v_term from public.organizations o where o.id = v_org;
  if v_term is null then raise exception 'No current term is set for this institution'; end if;

  select rp.require_adviser_approval, rp.max_extra_units into v_req, v_maxx from public.registration_policies rp where rp.organization_id = v_org;
  v_req := coalesce(v_req, true); v_maxx := coalesce(v_maxx, 6);

  if p_type = 'prerequisite_waiver' then
    if p_course_id is null then raise exception 'Choose the course whose prerequisite should be waived'; end if;
    if not exists (select 1 from public.tertiary_courses c where c.id = p_course_id and c.organization_id = v_org) then
      raise exception 'Course not found'; end if;
  end if;
  if p_type = 'extra_units' and (p_extra_units is null or p_extra_units < 1 or p_extra_units > v_maxx) then
    raise exception 'Extra units must be between 1 and %', v_maxx; end if;

  v_status := case when v_req then 'pending_adviser' else 'pending_registry' end;
  begin
    insert into public.registration_amendment_requests (organization_id, learner_id, term_id, request_type, course_id, extra_units, reason, status, requested_by, requested_by_self)
    values (v_org, p_learner_id, v_term, p_type,
            case when p_type = 'prerequisite_waiver' then p_course_id end,
            case when p_type = 'extra_units' then p_extra_units end,
            v_reason, v_status, auth.uid(), v_self)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'A pending request of this type already exists for this student';
  end;
  perform public.log_academic_action('registration_amendment_requested', 'registration_amendment_requests', v_id, p_learner_id, null, null,
    jsonb_build_object('type', p_type, 'self', v_self));
  return jsonb_build_object('request_id', v_id, 'status', v_status);
end $$;

-- adviser decision
create function public.adviser_decide_amendment(p_request_id uuid, p_approve boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select q.id, q.organization_id, q.learner_id, q.status into r from public.registration_amendment_requests q where q.id = p_request_id for update;
  if r.id is null or r.organization_id is distinct from public.get_my_org_id() then raise exception 'Request not found'; end if;
  if r.status <> 'pending_adviser' then raise exception 'This request is not waiting for adviser approval'; end if;
  if not (public._is_adviser_for(r.learner_id) or coalesce(public.get_my_role() = 'admin', false)) then
    raise exception 'You are not an adviser for this student'; end if;
  if not coalesce(p_approve, false) and v_note is null then raise exception 'A note is required when rejecting a request'; end if;
  v_status := case when p_approve then 'pending_registry' else 'rejected' end;
  update public.registration_amendment_requests
     set adviser_id = auth.uid(), adviser_decision = case when p_approve then 'approved' else 'rejected' end,
         adviser_note = v_note, adviser_decided_at = now(), status = v_status
   where id = r.id;
  perform public.log_academic_action('registration_amendment_adviser', 'registration_amendment_requests', r.id, r.learner_id, null, null,
    jsonb_build_object('approve', p_approve));
  return jsonb_build_object('request_id', r.id, 'status', v_status);
end $$;

-- registry decision
create function public.registry_decide_amendment(p_request_id uuid, p_approve boolean, p_note text default null, p_valid_days integer default null) returns jsonb
language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_days int; v_pol int; v_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select q.* into r from public.registration_amendment_requests q where q.id = p_request_id for update;
  if r.id is null or r.organization_id is distinct from public.get_my_org_id() then raise exception 'Request not found'; end if;
  if not (coalesce(public.get_my_role() = 'admin', false) or coalesce(public.has_permission(auth.uid(), 'academic.registry_review'), false)) then
    raise exception 'Only the Registry can make the final decision'; end if;
  if r.status = 'pending_adviser' then raise exception 'Adviser approval is required first'; end if;
  if r.status <> 'pending_registry' then raise exception 'This request is not waiting for a Registry decision'; end if;
  if not coalesce(p_approve, false) and v_note is null then raise exception 'A note is required when rejecting a request'; end if;

  if p_approve then
    select rp.exception_valid_days into v_pol from public.registration_policies rp where rp.organization_id = r.organization_id;
    v_days := coalesce(p_valid_days, v_pol, 7);
    if v_days < 1 or v_days > 90 then raise exception 'The approval must be valid for between 1 and 90 days'; end if;
    insert into public.registration_exceptions (organization_id, learner_id, term_id, kind, course_id, extra_units, request_id, expires_at, granted_by)
    values (r.organization_id, r.learner_id, r.term_id,
            case r.request_type when 'late_registration' then 'window' else r.request_type end,
            r.course_id, r.extra_units, r.id, now() + make_interval(days => v_days), auth.uid());
  end if;
  v_status := case when p_approve then 'approved' else 'rejected' end;
  update public.registration_amendment_requests set registry_id = auth.uid(), registry_note = v_note, registry_decided_at = now(), status = v_status where id = r.id;
  perform public.log_academic_action('registration_amendment_registry', 'registration_amendment_requests', r.id, r.learner_id, null, null,
    jsonb_build_object('approve', p_approve, 'type', r.request_type));
  return jsonb_build_object('request_id', r.id, 'status', v_status);
end $$;

-- cancel
create function public.cancel_registration_amendment(p_request_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; v_ok boolean;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select q.id, q.organization_id, q.status, q.requested_by into r from public.registration_amendment_requests q where q.id = p_request_id for update;
  if r.id is null then raise exception 'Request not found'; end if;
  v_ok := r.requested_by = auth.uid()
          or (r.organization_id = public.get_my_org_id() and (coalesce(public.get_my_role() = 'admin', false)
              or coalesce(public.has_permission(auth.uid(), 'academic.registry_review'), false)
              or coalesce(public.has_permission(auth.uid(), 'students.manage'), false)));
  if not v_ok then raise exception 'Request not found'; end if;
  if r.status not in ('pending_adviser','pending_registry') then raise exception 'Only a pending request can be cancelled'; end if;
  update public.registration_amendment_requests set status = 'cancelled' where id = r.id;
  return jsonb_build_object('request_id', r.id, 'status', 'cancelled');
end $$;

-- status for screens
create function public.get_student_registration_status(p_learner_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
declare v_l record; v_self boolean; v_term uuid; v_rec record;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select l.id, l.organization_id, l.auth_user_id into v_l from public.learners l where l.id = p_learner_id;
  if v_l.id is null then raise exception 'Student not found'; end if;
  v_self := coalesce(v_l.auth_user_id = auth.uid(), false);
  if not v_self and public.get_my_org_id() is distinct from v_l.organization_id then raise exception 'Not authorized for this institution'; end if;
  select o.current_term_id into v_term from public.organizations o where o.id = v_l.organization_id;
  select r.programme_id, r.current_level into v_rec from public.tertiary_student_records r where r.learner_id = p_learner_id;
  return jsonb_build_object(
    'term_id', v_term,
    'window', public._registration_window(v_l.organization_id, v_term, v_rec.programme_id, v_rec.current_level),
    'window_exception', public._reg_window_exception(p_learner_id, v_term),
    'extra_units', public._reg_extra_units(p_learner_id, v_term),
    'exceptions', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'course_code', c.code, 'extra_units', e.extra_units, 'expires_at', e.expires_at) order by e.created_at desc), '[]'::jsonb)
                     from public.registration_exceptions e left join public.tertiary_courses c on c.id = e.course_id
                    where e.learner_id = p_learner_id and e.term_id = v_term and e.revoked_at is null and e.expires_at > now()),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'type', q.request_type, 'course_code', c.code, 'extra_units', q.extra_units,
                    'reason', q.reason, 'status', q.status, 'adviser_note', q.adviser_note, 'registry_note', q.registry_note, 'created_at', q.created_at) order by q.created_at desc), '[]'::jsonb)
                   from public.registration_amendment_requests q left join public.tertiary_courses c on c.id = q.course_id
                  where q.learner_id = p_learner_id and q.term_id = v_term)
  );
end $$;

-- engine: register (honours approved exceptions)
create or replace function public.register_student_courses(p_learner_id uuid, p_subject_ids uuid[], p_override_reason text default null)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare
  v_l record; v_org uuid; v_self boolean; v_registry boolean; v_force boolean := false; v_late boolean := false;
  v_rec record; v_term uuid; v_session uuid; v_win jsonb; v_cur uuid; v_all uuid[]; v_new uuid[];
  v_errors jsonb := '[]'::jsonb; v_invalid jsonb; v_missing jsonb; v_elective jsonb := '[]'::jsonb;
  v_prereq jsonb; v_coreq jsonb; v_units numeric; v_min int; v_max int; v_eg record; v_cnt int; v_sum numeric;
  v_ob jsonb; v_sid uuid; v_reg uuid; v_reason text := nullif(btrim(coalesce(p_override_reason, '')), '');
  v_exc boolean; v_extra int;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_subject_ids is null or cardinality(p_subject_ids) = 0 then raise exception 'Select at least one course'; end if;
  select l.id, l.organization_id, l.status, l.is_active, l.auth_user_id into v_l from public.learners l where l.id = p_learner_id;
  if v_l.id is null then raise exception 'Student not found'; end if;
  v_org := v_l.organization_id;
  v_self := coalesce(v_l.auth_user_id = auth.uid(), false);
  v_registry := coalesce(public.get_my_role() = 'admin', false) or coalesce(public.has_permission(auth.uid(), 'academic.registry_review'), false);
  if not v_self then
    if public.get_my_org_id() is distinct from v_org then raise exception 'Not authorized for this institution'; end if;
    if not (coalesce(public.get_my_role() = 'admin', false) or coalesce(public.has_permission(auth.uid(), 'students.manage'), false)) then
      raise exception 'You do not have permission to register courses for this student'; end if;
  end if;

  if v_self then
    v_ob := public.get_student_onboarding_status(p_learner_id);
    if v_ob->>'status' not in ('completed', 'not_configured') then
      return jsonb_build_object('success', false, 'errors', jsonb_build_array('Please complete your onboarding profile before registering for courses'), 'onboarding_status', v_ob);
    end if;
  end if;

  select r.programme_id, r.current_level, r.academic_status into v_rec from public.tertiary_student_records r where r.learner_id = p_learner_id;
  if v_rec.programme_id is null then
    return jsonb_build_object('success', false, 'errors', jsonb_build_array('This student has no academic record')); end if;
  if v_l.status <> 'active' or not v_l.is_active or v_rec.academic_status in ('suspended','withdrawn','graduated','deferred','transferred','pending_enrolment') then
    return jsonb_build_object('success', false, 'errors', jsonb_build_array(format('Registration is not available for a student whose status is %s', coalesce(nullif(v_rec.academic_status, ''), v_l.status)))); end if;

  select o.current_term_id into v_term from public.organizations o where o.id = v_org;
  if v_term is null then return jsonb_build_object('success', false, 'errors', jsonb_build_array('No current term is set for this institution')); end if;
  select t.session_id into v_session from public.terms t where t.id = v_term;

  v_win := public._registration_window(v_org, v_term, v_rec.programme_id, v_rec.current_level);
  v_exc := public._reg_window_exception(p_learner_id, v_term);
  if v_win->>'state' in ('not_open', 'closed') then
    if v_exc then
      v_late := true;
    elsif not v_self and v_registry and v_reason is not null then
      v_force := true;
    else
      return jsonb_build_object('success', false, 'window', v_win, 'errors', jsonb_build_array(
        case when v_win->>'state' = 'not_open'
             then format('Course registration opens on %s', to_char((v_win->>'opens_at')::timestamptz, 'DD Mon YYYY HH24:MI'))
             when v_self then 'Course registration is closed. Submit an amendment request to the Registry.'
             else 'Course registration is closed. A Registry override reason is required.' end));
    end if;
  elsif v_win->>'state' = 'late' then
    v_late := true;
  end if;

  v_cur := public._student_curriculum_row(p_learner_id, v_term);
  if v_cur is null then
    return jsonb_build_object('success', false, 'errors', jsonb_build_array('No curriculum configured for this student''s programme and level')); end if;

  if cardinality(p_subject_ids) <> (select count(distinct x) from unnest(p_subject_ids) x) then
    v_errors := v_errors || jsonb_build_array('Duplicate course selected in the same submission'); end if;

  select coalesce(array_agg(x), '{}'::uuid[]) into v_new
    from (select distinct unnest(p_subject_ids) as x) q
   where not exists (select 1 from public.course_registrations cr where cr.learner_id = p_learner_id and cr.term_id = v_term
                        and cr.status = 'registered' and cr.subject_id = q.x);
  select coalesce(array_agg(distinct q.x), '{}'::uuid[]) into v_all from (
    select unnest(p_subject_ids) as x
    union
    select cr.subject_id from public.course_registrations cr where cr.learner_id = p_learner_id and cr.term_id = v_term and cr.status = 'registered'
  ) q;

  select coalesce(jsonb_agg(jsonb_build_object('id', sid)), '[]'::jsonb) into v_invalid
    from unnest(v_new) sid where not exists (select 1 from public.subjects s where s.id = sid and s.curriculum_id = v_cur);
  if jsonb_array_length(v_invalid) > 0 then
    v_errors := v_errors || jsonb_build_array(format('%s selected course(s) are not part of this student''s curriculum', jsonb_array_length(v_invalid))); end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'name', s.name,
           'is_carryover', coalesce(public._course_latest_outcome(p_learner_id, s.id, v_term) = 'fail', false))), '[]'::jsonb)
    into v_missing from public.subjects s
   where s.curriculum_id = v_cur and s.course_type = 'core' and not (s.id = any(v_all));
  if jsonb_array_length(v_missing) > 0 then
    v_errors := v_errors || jsonb_build_array(format('%s required compulsory course(s) are missing (including any carryover courses that must be retaken)', jsonb_array_length(v_missing))); end if;

  for v_eg in select * from public.elective_groups where curriculum_id = v_cur loop
    select count(*), coalesce(sum(s.credit_unit), 0) into v_cnt, v_sum
      from public.elective_group_subjects egs join public.subjects s on s.id = egs.subject_id
     where egs.elective_group_id = v_eg.id and egs.subject_id = any(v_all);
    if v_eg.min_select is not null or v_eg.max_select is not null then
      if (v_eg.min_select is not null and v_cnt < v_eg.min_select) or (v_eg.max_select is not null and v_cnt > v_eg.max_select) then
        v_elective := v_elective || jsonb_build_array(jsonb_build_object('group', v_eg.name, 'min', v_eg.min_select, 'max', v_eg.max_select, 'selected', v_cnt)); end if;
    elsif v_eg.choose_count is not null and v_cnt <> v_eg.choose_count then
      v_elective := v_elective || jsonb_build_array(jsonb_build_object('group', v_eg.name, 'required', v_eg.choose_count, 'selected', v_cnt));
    end if;
    if v_eg.choose_credit_units is not null and v_sum <> v_eg.choose_credit_units then
      v_elective := v_elective || jsonb_build_array(jsonb_build_object('group', v_eg.name, 'required_credit_units', v_eg.choose_credit_units, 'selected_credit_units', v_sum)); end if;
  end loop;
  if jsonb_array_length(v_elective) > 0 then v_errors := v_errors || jsonb_build_array('One or more elective group selections are invalid'); end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'code', q.code, 'requires', q.req)), '[]'::jsonb) into v_prereq from (
    select s.id, s.code, rc.code as req from public.subjects s
      join public.course_prerequisites cp on cp.course_id = s.course_id and cp.kind = 'prerequisite' and cp.is_active
      join public.tertiary_courses rc on rc.id = cp.requires_course_id
     where s.id = any(v_new) and not public._course_requirement_met(p_learner_id, cp.requires_course_id)
       and not public._prereq_waived(p_learner_id, s.course_id)
    union all
    select s.id, s.code, ps.code from public.subjects s join public.subjects ps on ps.id = s.prerequisite_subject_id
     where s.id = any(v_new) and s.course_id is null
       and not exists (select 1 from public.course_registrations cr join public.subjects os on os.id = cr.subject_id
                        where cr.learner_id = p_learner_id and os.code = ps.code and cr.status = 'registered' and cr.grade_outcome in ('pass','exempt'))
  ) q;
  if jsonb_array_length(v_prereq) > 0 then
    v_errors := v_errors || jsonb_build_array(format('%s course(s) cannot be registered because a prerequisite has not been passed', jsonb_array_length(v_prereq))); end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'requires', rc.code)), '[]'::jsonb) into v_coreq
    from public.subjects s
    join public.course_prerequisites cp on cp.course_id = s.course_id and cp.kind = 'corequisite' and cp.is_active
    join public.tertiary_courses rc on rc.id = cp.requires_course_id
   where s.id = any(v_new)
     and not public._course_requirement_met(p_learner_id, cp.requires_course_id)
     and not exists (select 1 from public.subjects os where os.id = any(v_all) and os.course_id = cp.requires_course_id);
  if jsonb_array_length(v_coreq) > 0 then
    v_errors := v_errors || jsonb_build_array(format('%s course(s) need a co-requisite course to be registered in the same semester', jsonb_array_length(v_coreq))); end if;

  select coalesce(sum(s.credit_unit), 0) into v_units from public.subjects s where s.id = any(v_all);
  select p.min_credit_units, p.max_credit_units into v_min, v_max from public.programmes p where p.id = v_rec.programme_id;
  v_extra := public._reg_extra_units(p_learner_id, v_term);
  if v_max is not null then v_max := v_max + v_extra; end if;
  if v_min is not null and v_units < v_min then v_errors := v_errors || jsonb_build_array(format('Total units (%s) is below the minimum required (%s)', v_units, v_min)); end if;
  if v_max is not null and v_units > v_max then v_errors := v_errors || jsonb_build_array(format('Total units (%s) exceeds the maximum allowed (%s)', v_units, v_max)); end if;

  if jsonb_array_length(v_errors) > 0 then
    return jsonb_build_object('success', false, 'errors', v_errors, 'missing_compulsory', v_missing, 'elective_problems', v_elective,
      'prerequisite_problems', v_prereq, 'corequisite_problems', v_coreq, 'invalid_subjects', v_invalid, 'total_units', v_units, 'window', v_win);
  end if;

  foreach v_sid in array v_new loop
    insert into public.course_registrations (organization_id, learner_id, subject_id, session_id, term_id, status, registered_by)
    values (v_org, p_learner_id, v_sid, v_session, v_term, 'registered', case when v_self then null else auth.uid() end)
    on conflict (learner_id, subject_id, term_id) do update
      set status = 'registered', registered_at = now(), registered_by = excluded.registered_by,
          dropped_at = null, dropped_by = null, drop_reason = null
      where public.course_registrations.status = 'dropped';
    select cr.id into v_reg from public.course_registrations cr where cr.learner_id = p_learner_id and cr.subject_id = v_sid and cr.term_id = v_term;
    insert into public.course_registration_events (organization_id, registration_id, learner_id, event_type, reason, actor_id, details)
    values (v_org, v_reg, p_learner_id, case when v_force then 'override' when v_late then 'late_registered' else 'registered' end,
            v_reason, auth.uid(), jsonb_build_object('self', v_self, 'window', v_win->>'state', 'exception', v_exc));
  end loop;

  perform public.log_academic_action('student_course_registration', 'course_registrations', p_learner_id, p_learner_id, null, null,
    jsonb_build_object('subject_ids', v_new, 'total_units', v_units, 'self_registered', v_self, 'late', v_late, 'override', v_force));
  return jsonb_build_object('success', true, 'total_units', v_units, 'registered_subject_ids', v_new, 'window_state', v_win->>'state',
                            'late', v_late, 'override', v_force, 'extra_units', v_extra);
end $$;

-- engine: drop (honours approved window exception)
create or replace function public.drop_registered_course(p_learner_id uuid, p_subject_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare
  v_l record; v_org uuid; v_self boolean; v_registry boolean; v_force boolean := false;
  v_rec record; v_term uuid; v_win jsonb; v_reg record; v_subj record; v_eg record; v_cnt int; v_units numeric; v_min int; v_exc boolean;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select l.id, l.organization_id, l.auth_user_id into v_l from public.learners l where l.id = p_learner_id;
  if v_l.id is null then raise exception 'Student not found'; end if;
  v_org := v_l.organization_id;
  v_self := coalesce(v_l.auth_user_id = auth.uid(), false);
  v_registry := coalesce(public.get_my_role() = 'admin', false) or coalesce(public.has_permission(auth.uid(), 'academic.registry_review'), false);
  if not v_self then
    if public.get_my_org_id() is distinct from v_org then raise exception 'Not authorized for this institution'; end if;
    if not (coalesce(public.get_my_role() = 'admin', false) or coalesce(public.has_permission(auth.uid(), 'students.manage'), false)) then
      raise exception 'You do not have permission to change this student''s registration'; end if;
  end if;
  v_force := not v_self and v_registry and v_reason is not null;

  select o.current_term_id into v_term from public.organizations o where o.id = v_org;
  select r.programme_id, r.current_level into v_rec from public.tertiary_student_records r where r.learner_id = p_learner_id;
  select cr.id, cr.status into v_reg from public.course_registrations cr where cr.learner_id = p_learner_id and cr.subject_id = p_subject_id and cr.term_id = v_term;
  if v_reg.id is null or v_reg.status <> 'registered' then raise exception 'This course is not currently registered'; end if;

  v_win := public._registration_window(v_org, v_term, v_rec.programme_id, v_rec.current_level);
  v_exc := public._reg_window_exception(p_learner_id, v_term);
  if (v_win->>'add_drop_open')::boolean is not true and not v_force and not v_exc then
    raise exception 'The add/drop period has closed. Submit an amendment request to the Registry.'; end if;

  select s.course_type, s.credit_unit, s.course_id, s.curriculum_id into v_subj from public.subjects s where s.id = p_subject_id;
  if v_subj.course_type = 'core' and not v_force then
    raise exception 'A compulsory course cannot be dropped. Contact the Registry.'; end if;

  if not v_force then
    for v_eg in select eg.* from public.elective_groups eg join public.elective_group_subjects egs on egs.elective_group_id = eg.id
                 where egs.subject_id = p_subject_id and eg.curriculum_id = v_subj.curriculum_id loop
      select count(*) into v_cnt from public.elective_group_subjects egs
        join public.course_registrations cr on cr.subject_id = egs.subject_id and cr.learner_id = p_learner_id and cr.term_id = v_term and cr.status = 'registered'
       where egs.elective_group_id = v_eg.id and egs.subject_id <> p_subject_id;
      if v_cnt < coalesce(v_eg.min_select, v_eg.choose_count, 0) then
        raise exception 'Dropping this course would leave the elective group "%" below its minimum', v_eg.name; end if;
    end loop;

    select coalesce(sum(s.credit_unit), 0) into v_units from public.course_registrations cr join public.subjects s on s.id = cr.subject_id
     where cr.learner_id = p_learner_id and cr.term_id = v_term and cr.status = 'registered' and cr.subject_id <> p_subject_id;
    select p.min_credit_units into v_min from public.programmes p where p.id = v_rec.programme_id;
    if v_min is not null and v_units < v_min then
      raise exception 'Dropping this course would bring your total units (%) below the minimum (%)', v_units, v_min; end if;

    if v_subj.course_id is not null and exists (
         select 1 from public.course_prerequisites cp join public.subjects s2 on s2.course_id = cp.course_id
           join public.course_registrations cr on cr.subject_id = s2.id and cr.learner_id = p_learner_id and cr.term_id = v_term and cr.status = 'registered'
          where cp.kind = 'corequisite' and cp.is_active and cp.requires_course_id = v_subj.course_id) then
      raise exception 'Another registered course needs this course as a co-requisite'; end if;
  end if;

  update public.course_registrations
     set status = 'dropped', dropped_at = now(), dropped_by = case when v_self then null else auth.uid() end, drop_reason = v_reason
   where id = v_reg.id;
  insert into public.course_registration_events (organization_id, registration_id, learner_id, event_type, reason, actor_id, details)
  values (v_org, v_reg.id, p_learner_id, case when v_force then 'override' else 'dropped' end, v_reason, auth.uid(),
          jsonb_build_object('self', v_self, 'window', v_win->>'state', 'action', 'drop', 'exception', v_exc));
  perform public.log_academic_action('course_dropped', 'course_registrations', v_reg.id, p_learner_id, null, null,
    jsonb_build_object('subject_id', p_subject_id, 'self', v_self, 'override', v_force));
  return jsonb_build_object('success', true, 'status', 'dropped', 'override', v_force);
end $$;

revoke all on function public.request_registration_amendment(uuid, text, text, uuid, integer),
  public.adviser_decide_amendment(uuid, boolean, text), public.registry_decide_amendment(uuid, boolean, text, integer),
  public.cancel_registration_amendment(uuid), public.get_student_registration_status(uuid) from public, anon;
grant execute on function public.request_registration_amendment(uuid, text, text, uuid, integer),
  public.adviser_decide_amendment(uuid, boolean, text), public.registry_decide_amendment(uuid, boolean, text, integer),
  public.cancel_registration_amendment(uuid), public.get_student_registration_status(uuid) to authenticated;
revoke all on function public.register_student_courses(uuid, uuid[], text), public.drop_registered_course(uuid, uuid, text) from public, anon;
grant execute on function public.register_student_courses(uuid, uuid[], text), public.drop_registered_course(uuid, uuid, text) to authenticated;

commit;
