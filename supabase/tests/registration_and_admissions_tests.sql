-- Eduxellence: admissions + registration engine test script (everything rolls back at the end)
-- Requires Migrations 1-9 applied.

drop function if exists public._zz_t(text, text, text, text), public._zz_as(text), public._zz_assert(boolean, text), public._zz_c(text);
drop function if exists public._zz_ids(text[]), public._zz_reg(text[], text), public._zz_drop(text, text);
drop table if exists pg_temp.ctx, pg_temp.res;

create temp table ctx(k text primary key, v text);
create temp table res(seq int generated always as identity, step text, outcome text);
grant all on table ctx, res to public;

create function public._zz_c(p text) returns text language sql stable as $f$ select v from pg_temp.ctx where k = p $f$;
create function public._zz_assert(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin if p_ok is not true then raise exception 'ASSERT: %', p_msg; end if; end $f$;
create function public._zz_as(p_key text) returns void language plpgsql as $f$
declare uid text := (select v from pg_temp.ctx where k = p_key);
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid, true);
end $f$;
create function public._zz_t(p_step text, p_expect text, p_stmt text, p_match text default null) returns void language plpgsql as $f$
declare v_out text;
begin
  begin
    execute p_stmt;
    v_out := case when p_expect = 'err' then 'FAIL: expected an error but it succeeded' else 'PASS' end;
  exception when others then
    if p_expect = 'err' and (p_match is null or sqlerrm ilike '%' || p_match || '%') then v_out := 'PASS (blocked: ' || left(sqlerrm, 70) || ')';
    elsif p_expect = 'blocked' and sqlerrm not like 'ASSERT:%' then v_out := 'PASS (blocked: ' || left(sqlerrm, 70) || ')';
    else v_out := 'FAIL: ' || left(sqlerrm, 400); end if;
  end;
  insert into pg_temp.res(step, outcome) values (p_step, v_out);
end $f$;
grant execute on function public._zz_c(text), public._zz_assert(boolean, text), public._zz_as(text), public._zz_t(text, text, text, text) to public, anon, authenticated;

do $pick$
declare a record; b record;
begin
  select id, organization_id into a from public.users where role::text = 'admin' and organization_id is not null order by organization_id, id limit 1;
  select id, organization_id into b from public.users where role::text = 'admin' and organization_id is not null and organization_id <> a.organization_id order by organization_id, id limit 1;
  if b.id is null then raise exception 'Need an admin user in two different organizations'; end if;
  insert into pg_temp.ctx values ('adminA', a.id::text), ('orgA', a.organization_id::text), ('adminB', b.id::text), ('orgB', b.organization_id::text);
end $pick$;

do $seed$
declare x text; o uuid; f uuid; d uuid; p uuid; s uuid; v1 uuid; v2 uuid; it uuid;
begin
  foreach x in array array['A','B'] loop
    o := (select v from pg_temp.ctx where k = 'org' || x)::uuid;
    insert into public.faculties (organization_id, name, code) values (o, 'ZZ Faculty', 'ZZF') returning id into f;
    insert into public.departments (organization_id, faculty_id, name, code) values (o, f, 'ZZ Department', 'ZZD') returning id into d;
    insert into public.programmes (organization_id, department_id, name, code, degree_type, duration_years) values (o, d, 'ZZ Computer Science', 'ZZCS', 'BSc', 4) returning id into p;
    insert into public.academic_sessions (organization_id, name, start_date, end_date) values (o, 'ZZ 2026/2027', '2026-09-01', '2027-07-31') returning id into s;
    insert into public.curriculum_versions (organization_id, programme_id, label, version_year, status) values (o, p, '2026', 2026, 'approved') returning id into v1;
    insert into public.curriculum_versions (organization_id, programme_id, label, version_year, status) values (o, p, '2027', 2027, 'approved') returning id into v2;
    insert into public.curriculum_version_intakes (version_id, organization_id, programme_id, session_id) values (v1, o, p, s);
    insert into public.admission_intakes (organization_id, name, entry_session_id, status, admission_prefix) values (o, 'ZZ 2026 Intake', s, 'open', 'ZZ') returning id into it;
    insert into public.matric_number_formats (organization_id, prefix, template, seq_padding) values (o, 'ZZM', '{PREFIX}/{YEAR}/{PROG}/{SEQ}', 4);
    insert into pg_temp.ctx values ('prog'||x, p::text), ('cv1'||x, v1::text), ('cv2'||x, v2::text), ('intake'||x, it::text);
  end loop;
end $seed$;

set local role authenticated;
select public._zz_as('adminA');

select public._zz_t('T01 create application', 'ok', $s$ insert into public.admission_applications (organization_id, intake_id, first_name, last_name, email, date_of_birth, gender) values (public._zz_c('orgA')::uuid, public._zz_c('intakeA')::uuid, 'Zed', 'Tester', 'zz.tester@example.test', '2005-01-01', 'F') $s$);
select public._zz_t('setup: store application id', 'ok', $s$ insert into pg_temp.ctx select 'appA', id::text from public.admission_applications where email = 'zz.tester@example.test' $s$);
select public._zz_t('T02 duplicate email in same intake blocked', 'err', $s$ insert into public.admission_applications (organization_id, intake_id, first_name, last_name, email) values (public._zz_c('orgA')::uuid, public._zz_c('intakeA')::uuid, 'Zed', 'Copy', 'ZZ.Tester@example.test') $s$, 'duplicate');
select public._zz_t('T03 issue offer with mandatory condition', 'ok', $s$ insert into pg_temp.ctx select 'offerA', (public.issue_admission_offer(public._zz_c('appA')::uuid, public._zz_c('progA')::uuid, '100', null, '[{"type":"document","description":"Certificate verification","mandatory":true}]'::jsonb))->>'offer_id' $s$);
select public._zz_t('T04 admission number follows intake format', 'ok', $s$ select public._zz_assert(exists(select 1 from public.admission_applications where id = public._zz_c('appA')::uuid and admission_number ~ '^ZZ/2026/[0-9]{4}$'), 'unexpected admission number') $s$);
select public._zz_t('T05 convert before acceptance blocked', 'err', $s$ select public.convert_admission_to_student(public._zz_c('appA')::uuid) $s$, 'accepted offer');
select public._zz_t('T06 record offer acceptance', 'ok', $s$ select public.respond_admission_offer(public._zz_c('offerA')::uuid, true) $s$);
select public._zz_t('T07 convert to student', 'ok', $s$ insert into pg_temp.ctx select kv.k, kv.v from (select public.convert_admission_to_student(public._zz_c('appA')::uuid) as r) x, lateral (values ('learnerA', x.r->>'learner_id'), ('recA', x.r->>'student_record_id')) as kv(k, v) $s$);
select public._zz_t('T08 curriculum auto-assigned from entry session', 'ok', $s$ select public._zz_assert(exists(select 1 from public.student_curriculum_assignments where student_record_id = public._zz_c('recA')::uuid and assignment_kind = 'auto' and curriculum_version_id = public._zz_c('cv1A')::uuid and superseded_at is null), 'auto assignment missing') $s$);
select public._zz_t('T09 enrolment blocked while condition outstanding', 'err', $s$ select public.complete_student_enrolment(public._zz_c('recA')::uuid) $s$, 'condition');

reset role;
select public._zz_t('T10 pending student is not billed', 'ok', $s$ select public._zz_assert((select bucket from public._learner_billing_classification(public._zz_c('orgA')::uuid) where learner_id = public._zz_c('learnerA')::uuid) <> 'included', 'pending student would be billed') $s$);
set local role authenticated;
select public._zz_as('adminA');

select public._zz_t('setup: store condition id', 'ok', $s$ insert into pg_temp.ctx select 'condA', id::text from public.admission_offer_conditions where offer_id = public._zz_c('offerA')::uuid $s$);
select public._zz_t('T11 verify condition', 'ok', $s$ select public.set_offer_condition_status(public._zz_c('condA')::uuid, 'verified') $s$);
select public._zz_t('T12 complete enrolment and issue activation', 'ok', $s$ insert into pg_temp.ctx select 'activation', (public.complete_student_enrolment(public._zz_c('recA')::uuid))->'activation'::text $s$);
select public._zz_t('T13 student active, two status rows, activation issued', 'ok', $s$ select public._zz_assert((select academic_status from public.tertiary_student_records where id = public._zz_c('recA')::uuid) = 'active' and (select is_active from public.learners where id = public._zz_c('learnerA')::uuid) and (select count(*) from public.enrolment_lifecycle where learner_id = public._zz_c('learnerA')::uuid) = 2 and public._zz_c('activation') is not null, 'enrolment state wrong') $s$);
select public._zz_t('T14 matriculate student', 'ok', $s$ insert into pg_temp.ctx select 'matricA', public.matriculate_student(public._zz_c('recA')::uuid)->>'matriculation_number' $s$);
select public._zz_t('T15 matric follows configured format', 'ok', $s$ select public._zz_assert(public._zz_c('matricA') ~ '^ZZM/2026/ZZCS/[0-9]{4}$', 'unexpected matric number') $s$);
select public._zz_t('T16 matriculation is idempotent', 'ok', $s$ select public._zz_assert(public.matriculate_student(public._zz_c('recA')::uuid)->>'matriculation_number' = public._zz_c('matricA'), 'number changed') $s$);
select public._zz_t('T17 direct matric edit blocked', 'err', $s$ update public.tertiary_student_records set matriculation_number = 'HACK/1' where id = public._zz_c('recA')::uuid $s$, 'never be changed');
select public._zz_t('T18 override without reason blocked', 'err', $s$ select public.assign_student_curriculum(public._zz_c('recA')::uuid, public._zz_c('cv2A')::uuid, null) $s$, 'reason');
select public._zz_t('T19 Registry override with reason', 'ok', $s$ select public.assign_student_curriculum(public._zz_c('recA')::uuid, public._zz_c('cv2A')::uuid, 'Approved transition test') $s$);
select public._zz_t('T20 history keeps previous and new version', 'ok', $s$ select public._zz_assert((select count(*) from public.student_curriculum_assignments where student_record_id = public._zz_c('recA')::uuid) = 2 and exists(select 1 from public.student_curriculum_assignments where student_record_id = public._zz_c('recA')::uuid and assignment_kind = 'registry_override' and previous_version_id = public._zz_c('cv1A')::uuid and curriculum_version_id = public._zz_c('cv2A')::uuid and reason is not null and assigned_by is not null), 'override history wrong') $s$);
select public._zz_t('T21 curriculum history cannot be deleted', 'blocked', $s$ with d as (delete from public.student_curriculum_assignments where student_record_id = public._zz_c('recA')::uuid returning 1) select public._zz_assert((select count(*) from d) = 0, 'history deleted') $s$);
select public._zz_t('T22 matric registry cannot be edited', 'blocked', $s$ with u as (update public.matric_number_registry set matriculation_number = 'X/1' where student_record_id = public._zz_c('recA')::uuid returning 1) select public._zz_assert((select count(*) from u) = 0, 'registry edited') $s$);
select public._zz_t('T23 approved curriculum version cannot be edited', 'err', $s$ update public.curriculum_versions set label = 'changed' where id = public._zz_c('cv1A')::uuid $s$, 'cannot be edited');

-- ===== BLOCK 1: registration engine v2 (staff path) =====
reset role;

create function public._zz_ids(variadic p_codes text[]) returns uuid[] language sql stable as $f$
  select array_agg(public._zz_c('s' || c)::uuid order by o) from unnest(p_codes) with ordinality t(c, o) $f$;
create function public._zz_reg(p_codes text[], p_reason text default null) returns jsonb language sql as $f$
  select public.register_student_courses(public._zz_c('learnerA')::uuid, public._zz_ids(variadic p_codes), p_reason) $f$;
create function public._zz_drop(p_code text, p_reason text default null) returns jsonb language sql as $f$
  select public.drop_registered_course(public._zz_c('learnerA')::uuid, public._zz_c('s' || p_code)::uuid, p_reason) $f$;
grant execute on function public._zz_ids(text[]), public._zz_reg(text[], text), public._zz_drop(text, text) to public, anon, authenticated;

select public._zz_t('setup: seed registration data', 'ok', $seed$
do $rs$
declare
  o uuid := public._zz_c('orgA')::uuid; l uuid := public._zz_c('learnerA')::uuid; p uuid := public._zz_c('progA')::uuid;
  sess uuid; t_cur uuid; t_old uuid; cf uuid; cs uuid; c1 uuid; g_cur uuid; g_old uuid; eg uuid; cid uuid; sid uuid; oid uuid; c record;
  mid uuid; scid uuid;
begin
  select m.id, m.grading_scale_config_id into mid, scid from public.grade_outcome_mappings m where m.grading_scale_config_id is not null limit 1;
  if mid is null then mid := gen_random_uuid(); scid := gen_random_uuid(); end if;
  select id into sess from public.academic_sessions where organization_id = o and name = 'ZZ 2026/2027';
  insert into public.terms (session_id, organization_id, name, start_date, end_date, semester)
    values (sess, o, 'ZZ First Semester', '2026-09-01', '2027-01-31', 'First') returning id into t_cur;
  insert into public.terms (session_id, organization_id, name, start_date, end_date, semester)
    values (sess, o, 'ZZ Earlier Semester', '2026-01-01', '2026-06-30', 'Second') returning id into t_old;
  update public.organizations set current_term_id = t_cur where id = o;
  update public.programmes set min_credit_units = 10, max_credit_units = 16 where id = p;

  insert into public.curricula (organization_id, programme_id, level, version_year, version_id, semester, is_active)
    values (o, p, '100', 2027, public._zz_c('cv2A')::uuid, 'First', true) returning id into cf;
  insert into public.curricula (organization_id, programme_id, level, version_year, version_id, semester, is_active)
    values (o, p, '100', 2027, public._zz_c('cv2A')::uuid, 'Second', true) returning id into cs;
  insert into public.curricula (organization_id, programme_id, level, version_year, version_id, semester, is_active)
    values (o, p, '100', 2026, public._zz_c('cv1A')::uuid, 'First', true) returning id into c1;

  insert into public.groups (organization_id, name, type, session_id, term_id, programme_id, level) values (o, 'ZZ Current Offerings', 'cohort'::public.group_type, sess, t_cur, p, '100') returning id into g_cur;
  insert into public.groups (organization_id, name, type, session_id, term_id, programme_id, level) values (o, 'ZZ Earlier Offerings', 'cohort'::public.group_type, sess, t_old, p, '100') returning id into g_old;

  for c in select * from (values
    ('ZZ101','Intro Programming','core',3,true,true), ('ZZ102','Data Structures','core',3,true,false),
    ('ZZ103','Discrete Maths','core',2,true,true), ('ZZE01','Elective One','elective',2,true,false),
    ('ZZE02','Elective Two','elective',2,true,false), ('ZZE03','Elective Three','elective',2,true,false),
    ('ZZE04','Elective Four','elective',2,true,false), ('ZZ107','Legacy Course','elective',2,false,true)
  ) v(code, title, ctype, units, cur, old) loop
    insert into public.tertiary_courses (organization_id, code, title) values (o, c.code, c.title) returning id into cid;
    insert into pg_temp.ctx values ('course_' || c.code, cid::text);
    if c.cur then
      insert into public.subjects (organization_id, group_id, name, code, course_id, curriculum_id, course_type, credit_unit)
        values (o, g_cur, c.title, c.code, cid, cf, c.ctype, c.units) returning id into sid;
      insert into pg_temp.ctx values ('s' || c.code, sid::text);
    end if;
    if c.old then
      insert into public.subjects (organization_id, group_id, name, code, course_id, course_type, credit_unit)
        values (o, g_old, c.title, c.code, cid, c.ctype, c.units) returning id into oid;
      insert into pg_temp.ctx values ('sOLD' || c.code, oid::text);
    end if;
  end loop;

  insert into public.elective_groups (curriculum_id, name, choose_count, min_select, max_select) values (cf, 'ZZ Electives', 1, 1, 2) returning id into eg;
  insert into public.elective_group_subjects (elective_group_id, subject_id)
    select eg, public._zz_c('s' || k)::uuid from unnest(array['ZZE01','ZZE02','ZZE03','ZZE04']) k;

  insert into public.course_prerequisites (organization_id, course_id, requires_course_id, kind) values
    (o, public._zz_c('course_ZZ102')::uuid, public._zz_c('course_ZZ101')::uuid, 'prerequisite'),
    (o, public._zz_c('course_ZZE02')::uuid, public._zz_c('course_ZZ107')::uuid, 'prerequisite'),
    (o, public._zz_c('course_ZZE03')::uuid, public._zz_c('course_ZZE01')::uuid, 'corequisite');

  alter table public.course_registrations disable trigger user;
  insert into public.course_registrations (organization_id, learner_id, subject_id, session_id, term_id, status, attempt_kind,
        grade_letter, grade_outcome, grade_outcome_mapping_id, grade_outcome_scale_config_id, grade_outcome_status) values
    (o, l, public._zz_c('sOLDZZ101')::uuid, sess, t_old, 'registered', 'first', 'A', 'pass', mid, scid, 'mapped'),
    (o, l, public._zz_c('sOLDZZ103')::uuid, sess, t_old, 'registered', 'first', 'F', 'fail', mid, scid, 'mapped'),
    (o, l, public._zz_c('sOLDZZ107')::uuid, sess, t_old, 'registered', 'first', 'B', null, null, null, 'unmapped');
  alter table public.course_registrations enable trigger user;

  insert into pg_temp.ctx values ('termCur', t_cur::text), ('curFirst', cf::text), ('curV1', c1::text);
end $rs$
$seed$);

set local role authenticated;
select public._zz_as('adminA');

select public._zz_t('R01 curriculum follows assigned version and semester', 'ok', $s$ select public._zz_assert((public.get_student_registration_options(public._zz_c('learnerA')::uuid)->>'curriculum_id')::uuid = public._zz_c('curFirst')::uuid, 'wrong curriculum row') $s$);

reset role;
select public._zz_t('setup: clear term semester', 'ok', $s$ update public.terms set semester = null where id = public._zz_c('termCur')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');
select public._zz_t('R02 missing term semester gives a clear error', 'err', $s$ select public.get_student_registration_options(public._zz_c('learnerA')::uuid) $s$, 'semester');
reset role;
select public._zz_t('setup: restore term semester', 'ok', $s$ update public.terms set semester = 'First' where id = public._zz_c('termCur')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');

select public._zz_t('setup: move student to the 2026 version', 'ok', $s$ select public.assign_student_curriculum(public._zz_c('recA')::uuid, public._zz_c('cv1A')::uuid, 'Registration test: older version') $s$);
select public._zz_t('R03 older assigned version is honoured', 'ok', $s$ select public._zz_assert((public.get_student_registration_options(public._zz_c('learnerA')::uuid)->>'curriculum_id')::uuid = public._zz_c('curV1')::uuid, 'assigned version ignored') $s$);
select public._zz_t('setup: move student back to the 2027 version', 'ok', $s$ select public.assign_student_curriculum(public._zz_c('recA')::uuid, public._zz_c('cv2A')::uuid, 'Registration test: back to current') $s$);

select public._zz_t('R04 failed course shows as carryover, passed one does not', 'ok', $s$
  select public._zz_assert(
    exists (select 1 from jsonb_array_elements(o.j->'compulsory_courses') e where e->>'code' = 'ZZ103' and (e->>'is_carryover')::boolean)
    and not exists (select 1 from jsonb_array_elements(o.j->'compulsory_courses') e where e->>'code' = 'ZZ101' and (e->>'is_carryover')::boolean),
    'carryover flags wrong')
  from (select public.get_student_registration_options(public._zz_c('learnerA')::uuid) as j) o $s$);
select public._zz_t('R05 prerequisite passed in an earlier term is recognised', 'ok', $s$
  select public._zz_assert(exists (select 1 from jsonb_array_elements(o.j->'compulsory_courses') e where e->>'code' = 'ZZ102' and (e->>'prerequisite_satisfied')::boolean), 'earlier-term pass not recognised')
  from (select public.get_student_registration_options(public._zz_c('learnerA')::uuid) as j) o $s$);
select public._zz_t('R06 unmapped result does not satisfy a prerequisite', 'ok', $s$
  select public._zz_assert(exists (select 1 from jsonb_array_elements(o.j->'elective_groups') g, jsonb_array_elements(g->'courses') c
                                    where c->>'code' = 'ZZE02' and (c->>'prerequisite_satisfied')::boolean = false), 'unmapped result counted as pass')
  from (select public.get_student_registration_options(public._zz_c('learnerA')::uuid) as j) o $s$);

select public._zz_t('R07 course outside the curriculum blocked', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and jsonb_array_length(r.j->'invalid_subjects') = 1, 'foreign course accepted')
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZ103','ZZE01','OLDZZ107']) as j) r $s$);
select public._zz_t('R10 missing carryover course blocked and flagged', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and (r.j->'missing_compulsory') @> '[{"is_carryover": true}]'::jsonb, 'carryover omission accepted')
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZE01']) as j) r $s$);
select public._zz_t('R11 unmapped prerequisite result blocks registration', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and jsonb_array_length(r.j->'prerequisite_problems') = 1, 'prerequisite not enforced')
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZ103','ZZE02']) as j) r $s$);
select public._zz_t('R12 elective minimum enforced', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and jsonb_array_length(r.j->'elective_problems') > 0, 'elective minimum not enforced')
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZ103']) as j) r $s$);
select public._zz_t('R13 elective maximum enforced', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and jsonb_array_length(r.j->'elective_problems') = 1, 'elective maximum not enforced')
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZ103','ZZE01','ZZE03','ZZE04']) as j) r $s$);
select public._zz_t('R14 co-requisite enforced', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and jsonb_array_length(r.j->'corequisite_problems') = 1, 'co-requisite not enforced')
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZ103','ZZE03']) as j) r $s$);

reset role;
select public._zz_t('setup: lower unit maximum', 'ok', $s$ update public.programmes set max_credit_units = 9 where id = public._zz_c('progA')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');
select public._zz_t('R15 credit-unit maximum enforced', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and (r.j->'errors')::text ilike '%exceeds the maximum%', 'unit maximum not enforced')
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZ103','ZZE01']) as j) r $s$);
reset role;
select public._zz_t('setup: restore unit maximum', 'ok', $s$ update public.programmes set max_credit_units = 16 where id = public._zz_c('progA')::uuid $s$);
select public._zz_t('setup: closed registration window', 'ok', $s$ insert into public.registration_windows (organization_id, term_id, opens_at, closes_at)
  values (public._zz_c('orgA')::uuid, public._zz_c('termCur')::uuid, now() - interval '10 days', now() - interval '5 days') $s$);
set local role authenticated;
select public._zz_as('adminA');

select public._zz_t('R16 closed window blocks staff without a reason', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and (r.j->'errors')::text ilike '%closed%', 'closed window not enforced')
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZ103','ZZE01']) as j) r $s$);
select public._zz_t('R17 Registry override registers with a reason', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean and (r.j->>'override')::boolean, 'override failed: ' || left(r.j::text, 300))
  from (select public._zz_reg(array['ZZ101','ZZ102','ZZ103','ZZE01'], 'Registry approved test case') as j) r $s$);
select public._zz_t('R17b override is recorded in the history', 'ok', $s$
  select public._zz_assert((select count(*) from public.course_registration_events where learner_id = public._zz_c('learnerA')::uuid and event_type = 'override') = 4,
    'override events: ' || (select count(*) from public.course_registration_events where learner_id = public._zz_c('learnerA')::uuid)::text) $s$);
select public._zz_t('R18 drop after add/drop closes is blocked', 'err', $s$ select public._zz_drop('ZZE01') $s$, 'add/drop');

reset role;
select public._zz_t('setup: open registration window', 'ok', $s$ update public.registration_windows set opens_at = now() - interval '1 day', closes_at = now() + interval '10 days',
  late_closes_at = null, add_drop_closes_at = now() + interval '10 days' where organization_id = public._zz_c('orgA')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');

select public._zz_t('R19 compulsory course cannot be dropped', 'err', $s$ select public._zz_drop('ZZ101') $s$, 'compulsory');
select public._zz_t('R20 dropping the only elective is blocked', 'err', $s$ select public._zz_drop('ZZE01') $s$, 'minimum');
select public._zz_t('R21 add a second elective later', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean and jsonb_array_length(r.j->'registered_subject_ids') = 1, 'add failed')
  from (select public._zz_reg(array['ZZE04']) as j) r $s$);
select public._zz_t('R22 drop the first elective', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean, 'drop failed') from (select public._zz_drop('ZZE01') as j) r $s$);
select public._zz_t('R23 re-adding a dropped course succeeds', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean, 're-add failed: ' || left(r.j::text, 300))
  from (select public._zz_reg(array['ZZE01']) as j) r $s$);
select public._zz_t('R23b dropped course reuses the same row and keeps its history', 'ok', $s$
  select public._zz_assert(
    (select count(*) from public.course_registrations where learner_id = public._zz_c('learnerA')::uuid and subject_id = public._zz_c('sZZE01')::uuid and term_id = public._zz_c('termCur')::uuid) = 1
    and (select status from public.course_registrations where learner_id = public._zz_c('learnerA')::uuid and subject_id = public._zz_c('sZZE01')::uuid) = 'registered'
    and (select count(*) from public.course_registration_events e join public.course_registrations cr on cr.id = e.registration_id
          where cr.learner_id = public._zz_c('learnerA')::uuid and cr.subject_id = public._zz_c('sZZE01')::uuid) = 3,
    'row not reactivated cleanly') $s$);
select public._zz_t('R24 registration history cannot be deleted', 'blocked', $s$ with d as (delete from public.course_registration_events where learner_id = public._zz_c('learnerA')::uuid returning 1)
  select public._zz_assert((select count(*) from d) = 0, 'history deleted') $s$);

reset role;
select public._zz_t('setup: late window and higher elective maximum', 'ok', $s$ with w as (update public.registration_windows set opens_at = now() - interval '20 days', closes_at = now() - interval '2 days',
  late_closes_at = now() + interval '5 days', add_drop_closes_at = now() + interval '5 days' where organization_id = public._zz_c('orgA')::uuid returning 1)
  update public.elective_groups set max_select = 3 where curriculum_id = public._zz_c('curFirst')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');
select public._zz_t('R25 late registration allowed', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean and (r.j->>'late')::boolean, 'late registration wrong: ' || left(r.j::text, 300))
  from (select public._zz_reg(array['ZZE03']) as j) r $s$);
select public._zz_t('R25b late registration is recorded', 'ok', $s$
  select public._zz_assert((select count(*) from public.course_registration_events where learner_id = public._zz_c('learnerA')::uuid and event_type = 'late_registered') = 1, 'late event missing') $s$);

reset role;
select public._zz_t('setup: suspend student', 'ok', $s$ update public.tertiary_student_records set academic_status = 'suspended' where id = public._zz_c('recA')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');
select public._zz_t('R26 suspended student cannot register', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and (r.j->'errors')::text ilike '%not available%', 'suspended student registered')
  from (select public._zz_reg(array['ZZE02']) as j) r $s$);
reset role;
select public._zz_t('setup: reinstate student', 'ok', $s$ update public.tertiary_student_records set academic_status = 'active' where id = public._zz_c('recA')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');

-- ===== BLOCK 1b: amendment and approval workflow =====
select public._zz_t('setup: adviser assignment', 'ok', $s$ insert into public.adviser_assignments (organization_id, user_id, programme_id)
  values (public._zz_c('orgA')::uuid, public._zz_c('adminA')::uuid, public._zz_c('progA')::uuid) $s$);
reset role;
select public._zz_t('setup: close the registration window completely', 'ok', $s$ update public.registration_windows set late_closes_at = null where organization_id = public._zz_c('orgA')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');

select public._zz_t('R60 late registration request is raised', 'ok', $s$ insert into pg_temp.ctx select 'reqLate',
  (public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'late_registration', 'Student was on approved medical leave'))->>'request_id' $s$);
select public._zz_t('R60b request waits for the adviser first', 'ok', $s$ select public._zz_assert((select status from public.registration_amendment_requests where id = public._zz_c('reqLate')::uuid) = 'pending_adviser', 'wrong first status') $s$);
select public._zz_t('R61 Registry cannot decide before the adviser', 'err', $s$ select public.registry_decide_amendment(public._zz_c('reqLate')::uuid, true, null) $s$, 'Adviser approval');
select public._zz_t('R62 adviser rejection needs a note', 'err', $s$ select public.adviser_decide_amendment(public._zz_c('reqLate')::uuid, false, null) $s$, 'note is required');
select public._zz_t('R63 adviser approves', 'ok', $s$ select public.adviser_decide_amendment(public._zz_c('reqLate')::uuid, true, 'Documents seen') $s$);
select public._zz_t('R63b request now waits for the Registry', 'ok', $s$ select public._zz_assert((select status from public.registration_amendment_requests where id = public._zz_c('reqLate')::uuid) = 'pending_registry', 'wrong status after adviser') $s$);
select public._zz_t('R64 Registry approves and grants the exception', 'ok', $s$ select public.registry_decide_amendment(public._zz_c('reqLate')::uuid, true, 'Approved') $s$);
select public._zz_t('R64b exception exists and request is approved', 'ok', $s$ select public._zz_assert((select status from public.registration_amendment_requests where id = public._zz_c('reqLate')::uuid) = 'approved'
  and (select count(*) from public.registration_exceptions where learner_id = public._zz_c('learnerA')::uuid and kind = 'window' and revoked_at is null and expires_at > now()) = 1, 'exception missing') $s$);
select public._zz_t('R65 registration with the exception passes the window check', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and (r.j->'errors')::text not ilike '%closed%' and jsonb_array_length(r.j->'prerequisite_problems') = 1,
    'exception not honoured: ' || left(r.j::text, 250))
  from (select public._zz_reg(array['ZZE02']) as j) r $s$);

select public._zz_t('R66 prerequisite waiver request is raised', 'ok', $s$ insert into pg_temp.ctx select 'reqWaive',
  (public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'prerequisite_waiver', 'Equivalent course passed at another institution', public._zz_c('course_ZZE02')::uuid))->>'request_id' $s$);
select public._zz_t('R67 duplicate pending request blocked', 'err', $s$ select public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'prerequisite_waiver', 'Same request again please', public._zz_c('course_ZZE02')::uuid) $s$, 'already exists');
select public._zz_t('R68 adviser approves the waiver', 'ok', $s$ select public.adviser_decide_amendment(public._zz_c('reqWaive')::uuid, true, 'ok') $s$);
select public._zz_t('R68b Registry approves the waiver', 'ok', $s$ select public.registry_decide_amendment(public._zz_c('reqWaive')::uuid, true, 'ok') $s$);

reset role;
select public._zz_t('setup: raise elective maximum and lower unit maximum', 'ok', $s$ with a as (update public.elective_groups set max_select = 4 where curriculum_id = public._zz_c('curFirst')::uuid returning 1)
  update public.programmes set max_credit_units = 14 where id = public._zz_c('progA')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');
select public._zz_t('R69 waiver works, but the unit maximum still applies', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and jsonb_array_length(r.j->'prerequisite_problems') = 0 and (r.j->'errors')::text ilike '%exceeds the maximum%',
    'waiver or cap wrong: ' || left(r.j::text, 250))
  from (select public._zz_reg(array['ZZE02']) as j) r $s$);

select public._zz_t('R70 extra units request is raised', 'ok', $s$ insert into pg_temp.ctx select 'reqUnits',
  (public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'extra_units', 'Needs to clear a carryover this semester', null, 2))->>'request_id' $s$);
select public._zz_t('R71 adviser approves extra units', 'ok', $s$ select public.adviser_decide_amendment(public._zz_c('reqUnits')::uuid, true, 'ok') $s$);
select public._zz_t('R71b Registry approves extra units', 'ok', $s$ select public.registry_decide_amendment(public._zz_c('reqUnits')::uuid, true, 'ok') $s$);
select public._zz_t('R72 registration succeeds with waiver and extra units', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean and (r.j->>'late')::boolean and (r.j->>'total_units')::numeric = 16, 'registration failed: ' || left(r.j::text, 250))
  from (select public._zz_reg(array['ZZE02']) as j) r $s$);
select public._zz_t('R73 extra units above the policy cap blocked', 'err', $s$ select public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'extra_units', 'Far too many units', null, 50) $s$, 'Extra units must be between');
select public._zz_t('R74 a reason is required', 'err', $s$ select public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'late_registration', 'ok') $s$, 'reason');

select public._zz_t('R75 a new late request can be rejected by the adviser', 'ok', $s$ insert into pg_temp.ctx select 'reqLate2',
  (public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'late_registration', 'Second late request for testing'))->>'request_id' $s$);
select public._zz_t('R75b adviser rejects with a note', 'ok', $s$ select public.adviser_decide_amendment(public._zz_c('reqLate2')::uuid, false, 'Not justified') $s$);
select public._zz_t('R75c rejected request is final', 'ok', $s$ select public._zz_assert((select status from public.registration_amendment_requests where id = public._zz_c('reqLate2')::uuid) = 'rejected', 'not rejected') $s$);
select public._zz_t('R76 pending request can be cancelled', 'ok', $s$ insert into pg_temp.ctx select 'reqCancel',
  (public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'prerequisite_waiver', 'Cancelled before decision', public._zz_c('course_ZZ103')::uuid))->>'request_id' $s$);
select public._zz_t('R76b cancel', 'ok', $s$ select public.cancel_registration_amendment(public._zz_c('reqCancel')::uuid) $s$);
select public._zz_t('R77 status shows requests and active exceptions', 'ok', $s$
  select public._zz_assert(jsonb_array_length(r.j->'requests') = 5 and jsonb_array_length(r.j->'exceptions') = 3 and (r.j->>'extra_units')::int = 2, 'status wrong: ' || left(r.j::text, 250))
  from (select public.get_student_registration_status(public._zz_c('learnerA')::uuid) as j) r $s$);

reset role;
select public._zz_t('setup: expire all exceptions', 'ok', $s$ update public.registration_exceptions set expires_at = now() - interval '1 minute' where learner_id = public._zz_c('learnerA')::uuid $s$);
set local role authenticated;
select public._zz_as('adminA');
select public._zz_t('R78 expired exception no longer opens the window', 'ok', $s$
  select public._zz_assert((r.j->>'success')::boolean is false and (r.j->'errors')::text ilike '%closed%', 'expired exception still honoured')
  from (select public._zz_reg(array['ZZE02']) as j) r $s$);

-- ===== Institution B admin: isolation =====
select public._zz_as('adminB');

select public._zz_t('T30 B cannot see any of A''s records', 'ok', $s$ select public._zz_assert((select count(*) from public.admission_applications where id = public._zz_c('appA')::uuid) + (select count(*) from public.admission_offers where id = public._zz_c('offerA')::uuid) + (select count(*) from public.learners where id = public._zz_c('learnerA')::uuid) + (select count(*) from public.tertiary_student_records where id = public._zz_c('recA')::uuid) + (select count(*) from public.student_curriculum_assignments where student_record_id = public._zz_c('recA')::uuid) + (select count(*) from public.matric_number_registry where student_record_id = public._zz_c('recA')::uuid) + (select count(*) from public.enrolment_lifecycle where learner_id = public._zz_c('learnerA')::uuid) + (select count(*) from public.admission_intakes where id = public._zz_c('intakeA')::uuid) = 0, 'B can read A records') $s$);
select public._zz_t('T31 B cannot convert A application', 'err', $s$ select public.convert_admission_to_student(public._zz_c('appA')::uuid) $s$, 'not found');
select public._zz_t('T32 B cannot matriculate A student', 'err', $s$ select public.matriculate_student(public._zz_c('recA')::uuid) $s$, 'not found');
select public._zz_t('T33 B cannot override A curriculum', 'err', $s$ select public.assign_student_curriculum(public._zz_c('recA')::uuid, public._zz_c('cv1B')::uuid, 'attack') $s$, 'not found');
select public._zz_t('T34 B cannot answer A offer', 'err', $s$ select public.respond_admission_offer(public._zz_c('offerA')::uuid, false) $s$, 'not found');
select public._zz_t('T35 B cannot change A condition', 'err', $s$ select public.set_offer_condition_status(public._zz_c('condA')::uuid, 'waived', 'attack') $s$, 'not found');
select public._zz_t('T36 B cannot create application in A', 'err', $s$ insert into public.admission_applications (organization_id, intake_id, first_name, last_name) values (public._zz_c('orgA')::uuid, public._zz_c('intakeA')::uuid, 'Evil', 'Insert') $s$);
select public._zz_t('T37 B cannot attach own application to A intake', 'err', $s$ insert into public.admission_applications (organization_id, intake_id, first_name, last_name) values (public._zz_c('orgB')::uuid, public._zz_c('intakeA')::uuid, 'Evil', 'Cross') $s$);
select public._zz_t('T38 B cannot read A academic record', 'err', $s$ select public.get_tertiary_academic_record_for(public._zz_c('learnerA')::uuid) $s$);
select public._zz_t('T39 B cannot update A student record', 'blocked', $s$ with u as (update public.tertiary_student_records set current_level = '999' where id = public._zz_c('recA')::uuid returning 1) select public._zz_assert((select count(*) from u) = 0, 'B updated A record') $s$);
select public._zz_t('T40 B can still work in its own institution', 'ok', $s$ insert into public.admission_applications (organization_id, intake_id, first_name, last_name, email) values (public._zz_c('orgB')::uuid, public._zz_c('intakeB')::uuid, 'Bee', 'Tester', 'zz.bee@example.test') $s$);

-- ===== BLOCK 2: registration isolation for institution B =====
select public._zz_t('R50 B cannot register A student', 'err', $s$ select public.register_student_courses(public._zz_c('learnerA')::uuid, public._zz_ids('ZZE04')) $s$, 'Not authorized');
select public._zz_t('R51 B cannot drop A registration', 'err', $s$ select public.drop_registered_course(public._zz_c('learnerA')::uuid, public._zz_c('sZZE04')::uuid) $s$, 'Not authorized');
select public._zz_t('R52 B sees none of A''s registration data', 'ok', $s$ select public._zz_assert(
  (select count(*) from public.course_registrations where learner_id = public._zz_c('learnerA')::uuid)
  + (select count(*) from public.course_registration_events where learner_id = public._zz_c('learnerA')::uuid)
  + (select count(*) from public.registration_windows where organization_id = public._zz_c('orgA')::uuid)
  + (select count(*) from public.course_prerequisites where organization_id = public._zz_c('orgA')::uuid) = 0, 'B can read A registration data') $s$);
select public._zz_t('R53 B cannot add prerequisites on A courses', 'err', $s$ insert into public.course_prerequisites (organization_id, course_id, requires_course_id)
  values (public._zz_c('orgB')::uuid, public._zz_c('course_ZZ101')::uuid, public._zz_c('course_ZZ102')::uuid) $s$);
select public._zz_t('R54 B cannot open a window on A''s term', 'err', $s$ insert into public.registration_windows (organization_id, term_id, opens_at, closes_at)
  values (public._zz_c('orgB')::uuid, public._zz_c('termCur')::uuid, now(), now() + interval '1 day') $s$);
select public._zz_t('R57 B cannot decide A''s request as adviser', 'err', $s$ select public.adviser_decide_amendment(public._zz_c('reqLate')::uuid, true, 'attack') $s$, 'not found');
select public._zz_t('R58 B cannot decide A''s request as Registry', 'err', $s$ select public.registry_decide_amendment(public._zz_c('reqLate')::uuid, true, 'attack') $s$, 'not found');
select public._zz_t('R59 B cannot raise a request for A''s student', 'err', $s$ select public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'late_registration', 'Attack from institution B') $s$, 'Not authorized');
select public._zz_t('R59b B cannot cancel A''s request', 'err', $s$ select public.cancel_registration_amendment(public._zz_c('reqLate')::uuid) $s$, 'not found');
select public._zz_t('R59c B sees none of A''s requests or exceptions', 'ok', $s$ select public._zz_assert((select count(*) from public.registration_amendment_requests where learner_id = public._zz_c('learnerA')::uuid)
  + (select count(*) from public.registration_exceptions where learner_id = public._zz_c('learnerA')::uuid)
  + (select count(*) from public.adviser_assignments where organization_id = public._zz_c('orgA')::uuid) = 0, 'B can read A workflow data') $s$);
select public._zz_t('R59d B cannot read A''s registration status', 'err', $s$ select public.get_student_registration_status(public._zz_c('learnerA')::uuid) $s$, 'Not authorized');

-- ===== Anonymous caller =====
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
select public._zz_t('T50 anon cannot issue offers', 'err', $s$ select public.issue_admission_offer(public._zz_c('appA')::uuid, public._zz_c('progA')::uuid) $s$);
select public._zz_t('T51 anon cannot matriculate', 'err', $s$ select public.matriculate_student(public._zz_c('recA')::uuid) $s$);
select public._zz_t('T52 anon sees no applications', 'blocked', $s$ select public._zz_assert((select count(*) from public.admission_applications) = 0, 'anon can read applications') $s$);
select public._zz_t('T53 anon sees no student records', 'blocked', $s$ select public._zz_assert((select count(*) from public.tertiary_student_records) = 0, 'anon can read student records') $s$);

-- ===== BLOCK 3: anonymous registration checks =====
select public._zz_t('R55 anon cannot register courses', 'err', $s$ select public.register_student_courses(public._zz_c('learnerA')::uuid, public._zz_ids('ZZE04')) $s$);
select public._zz_t('R56 anon cannot drop courses', 'err', $s$ select public.drop_registered_course(public._zz_c('learnerA')::uuid, public._zz_c('sZZE04')::uuid) $s$);
select public._zz_t('R57a anon cannot raise a request', 'err', $s$ select public.request_registration_amendment(public._zz_c('learnerA')::uuid, 'late_registration', 'Anonymous attempt') $s$);
select public._zz_t('R57b anon cannot decide a request', 'err', $s$ select public.registry_decide_amendment(public._zz_c('reqLate')::uuid, true, 'anon') $s$);
select public._zz_t('R57c anon cannot read registration status', 'err', $s$ select public.get_student_registration_status(public._zz_c('learnerA')::uuid) $s$);

reset role;
do $r$
declare t text;
begin
  select string_agg(rpad(step, 52) || ' ' || outcome, E'\n' order by seq) into t from pg_temp.res;
  raise exception E'\nTEST RESULTS (everything rolled back)\n%', t;
end $r$;
