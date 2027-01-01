-- Reports hotfix: payment cannot be bypassed, status cannot be forged, archived/published content is frozen.
-- Uses a real class teacher, administrator and (if present) principal of a school, acts through the
-- authenticated role with row security on, and rolls everything back.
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

create or replace function pg_temp.ins(o uuid, g uuid, t uuid, s uuid, u uuid, p_type text, p_status text, p_data text) returns text language sql as $f$
  select format($q$insert into public.reports (organization_id, group_id, term_id, session_id, type, status, report_status, created_by, report_data)
                   values (%L,%L,%L,%L,%L,'ready',%L,%L,%L)$q$, o, g, t, s, p_type, p_status, u, p_data);
$f$;

create or replace function pg_temp.mk(o uuid, g uuid, t uuid, s uuid, who uuid, st text, prev boolean, prov boolean) returns uuid language sql as $f$
  insert into public.reports (organization_id, group_id, term_id, session_id, type, status, report_status, created_by, report_data, deleted,
    submitted_by, submitted_at, approved_by, approved_at, published_by, published_at)
  values (o, g, t, s, 'broadsheet', 'ready', st, who,
    jsonb_build_object('preview', prev, 'learners', '[]'::jsonb, 'summary', jsonb_build_object('total_learners', 1)), false,
    case when st <> 'draft' then who end, case when st <> 'draft' then now() end,
    case when prov then who end, case when prov then now() end,
    case when prov then who end, case when prov then now() end)
  returning id;
$f$;

do $t$
declare
  v_org uuid; v_grp uuid; v_teacher uuid; v_admin uuid; v_principal uuid; v_term uuid; v_sess uuid; v_cur uuid; v_plan text;
  f_prev uuid; f_draft uuid; f_sub uuid; f_appr uuid; f_pub uuid; f_arch uuid; f_never uuid;
  v_full text; v_prev text;
begin
  select ta.teacher_id, ta.class_id, g.organization_id into v_teacher, v_grp, v_org
  from public.teacher_assignments ta
  join public.groups g on g.id = ta.class_id
  join public.organizations o on o.id = g.organization_id and o.type::text = 'school'
  join public.users tu on tu.id = ta.teacher_id and tu.organization_id = g.organization_id and tu.role::text not in ('admin', 'principal')
  where ta.role = 'class_teacher' and coalesce(ta.is_active, true)
    and exists (select 1 from public.users a where a.organization_id = g.organization_id and a.role::text = 'admin')
  order by exists (select 1 from public.users p where p.organization_id = g.organization_id and p.role::text = 'principal') desc, ta.created_at desc
  limit 1;
  if v_org is null then raise notice 'SKIPPED: no school with a class teacher and an administrator'; return; end if;

  select id into v_admin from public.users where organization_id = v_org and role::text = 'admin' limit 1;
  select id into v_principal from public.users where organization_id = v_org and role::text = 'principal' limit 1;
  select current_term_id into v_term from public.organizations where id = v_org;
  select session_id into v_sess from public.terms where id = v_term;
  v_cur := public._class_billing_term(v_org);
  select subscription_plan::text into v_plan from public.organizations
   where subscription_plan is not null and subscription_plan::text not in ('free', 'founding_500') limit 1;

  alter table public.reports disable trigger trg_report_entitlement;

  f_prev  := pg_temp.mk(v_org, v_grp, v_term, v_sess, v_teacher, 'draft', true, false);
  f_draft := pg_temp.mk(v_org, v_grp, v_term, v_sess, v_teacher, 'draft', false, false);
  f_sub   := pg_temp.mk(v_org, v_grp, v_term, v_sess, v_teacher, 'submitted', false, false);
  f_appr  := pg_temp.mk(v_org, v_grp, v_term, v_sess, v_teacher, 'approved', false, false);
  f_pub   := pg_temp.mk(v_org, v_grp, v_term, v_sess, v_teacher, 'published', false, true);
  f_arch  := pg_temp.mk(v_org, v_grp, v_term, v_sess, v_teacher, 'archived', false, true);
  f_never := pg_temp.mk(v_org, v_grp, v_term, v_sess, v_teacher, 'archived', false, false);

  -- A: preview bypass and direct inserts
  assert pg_temp.probe(v_teacher, pg_temp.ins(v_org, v_grp, v_term, v_sess, v_teacher, 'broadsheet', 'draft', '{"preview":true,"learners":[]}')) = 'ALLOWED', 'A1 a teacher must still be able to create a preview';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set report_data = jsonb_set(report_data,'{preview}','false') where id = %L$q$, f_prev)) like 'BLOCKED%', 'A2 a preview must not become a full result';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set report_data = report_data - 'preview' where id = %L$q$, f_prev)) like 'BLOCKED%', 'A3 removing the preview flag must be refused';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set report_status = 'submitted' where id = %L$q$, f_prev)) like 'BLOCKED%', 'A4 a preview must not be submitted';
  assert pg_temp.probe(v_teacher, pg_temp.ins(v_org, v_grp, v_term, v_sess, v_teacher, 'broadsheet', 'published', '{"preview":false,"learners":[]}')) like 'BLOCKED%', 'A5 a report must not be inserted already published';
  assert pg_temp.probe(v_teacher, pg_temp.ins(v_org, v_grp, v_term, v_sess, v_teacher, 'broadsheet', 'approved', '{"preview":false,"learners":[]}')) like 'BLOCKED%', 'A6 a report must not be inserted already approved';
  assert pg_temp.probe(v_teacher, pg_temp.ins(v_org, v_grp, v_term, v_sess, v_teacher, 'result_card', 'published', '{"learners":[]}')) like 'BLOCKED%', 'A7 other report types must not be inserted already published';

  -- B: status forging, unarchive, frozen content
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'published' where id = %L$q$, f_draft)) like 'BLOCKED%', 'B1 admin must not publish a draft';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'published' where id = %L$q$, f_sub)) like 'BLOCKED%', 'B2 admin must not publish an unapproved report';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set report_status = 'approved' where id = %L$q$, f_sub)) like 'BLOCKED%', 'B3 a teacher must not approve';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set report_status = 'published' where id = %L$q$, f_appr)) like 'BLOCKED%', 'B4 a teacher must not publish';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'archived' where id = %L$q$, f_draft)) = 'ALLOWED', 'B5 an administrator can still archive';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'published' where id = %L$q$, f_never)) like 'BLOCKED%', 'B6 a never-published report must not be unarchived as published';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'draft' where id = %L$q$, f_never)) like 'BLOCKED%', 'B7 archived must not return to draft';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'submitted' where id = %L$q$, f_arch)) like 'BLOCKED%', 'B8 archived must not return to submitted';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set report_status = 'published' where id = %L$q$, f_arch)) like 'BLOCKED%', 'B9 a teacher must not unarchive';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'published' where id = %L$q$, f_arch)) = 'ALLOWED', 'B10 a genuinely published result can be restored';
  assert pg_temp.probe(v_admin, format($q$update public.reports set approved_by = %L, approved_at = now() where id = %L$q$, v_admin, f_draft)) like 'BLOCKED%', 'B11 approval fields must not be forged';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_data = jsonb_set(report_data,'{summary,total_learners}','999') where id = %L$q$, f_pub)) like 'BLOCKED%', 'B12 published scores must not change';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set student_remarks = '{"zz":{"teacher_remark":"changed"}}'::jsonb where id = %L$q$, f_pub)) like 'BLOCKED%', 'B13 published remarks must not change';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_data = '{}'::jsonb where id = %L$q$, f_arch)) like 'BLOCKED%', 'B14 archived scores must not change';

  -- R: legitimate flows keep working
  assert pg_temp.probe(v_teacher, format($q$update public.reports set report_status = 'submitted' where id = %L$q$, f_draft)) = 'ALLOWED', 'R1 the class teacher can submit';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'published' where id = %L$q$, f_appr)) = 'ALLOWED', 'R3 an administrator can publish an approved report';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'archived' where id = %L$q$, f_pub)) = 'ALLOWED', 'R4 an administrator can archive';
  assert pg_temp.probe(v_admin, format($q$update public.reports set report_status = 'submitted', published_by = null, published_at = null where id = %L$q$, f_pub)) = 'ALLOWED', 'R5 existing unpublish keeps working';
  assert pg_temp.probe(v_admin, format($q$update public.reports set locked = true, locked_by = %L, locked_at = now() where id = %L$q$, v_admin, f_pub)) = 'ALLOWED', 'R6 an administrator can lock';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set student_remarks = '{"x":{"teacher_remark":"ok"}}'::jsonb where id = %L$q$, f_draft)) = 'ALLOWED', 'R7 remarks can be saved on a draft';
  assert pg_temp.probe(v_teacher, format($q$update public.reports set student_remarks = '{"x":{"teacher_remark":"ok"}}'::jsonb where id = %L$q$, f_sub)) = 'ALLOWED', 'R8 remarks can be saved on a submitted report';
  assert pg_temp.probe(v_admin, format($q$select 1 / (select count(*) from public.reports where id in (%L,%L))::int$q$, f_pub, f_arch)) = 'ALLOWED', 'R9 published and archived reports stay readable';

  -- E: principal
  if v_principal is not null then
    assert pg_temp.probe(v_principal, format($q$select 1 / (select count(*) from public.groups where id = %L)::int$q$, v_grp)) = 'ALLOWED', 'E1 a principal can read classes in their school';
    assert pg_temp.probe(v_principal, format($q$update public.reports set report_status = 'approved' where id = %L$q$, f_sub)) = 'ALLOWED', 'E2 a principal can approve a submitted report';
    assert pg_temp.probe(v_principal, format($q$update public.reports set report_status = 'published' where id = %L$q$, f_sub)) like 'BLOCKED%', 'E3 a principal must not publish';
  end if;

  -- T: class payment enforced in the database
  update public.organizations set subscription_plan = 'free', subscription_status = 'active', subscription_expires_at = null where id = v_org;
  delete from public.class_result_entitlements where organization_id = v_org;
  update public.subscription_invoices set access_until = now() - interval '1 day' where organization_id = v_org;
  update public.founding500_enrollments set promo_expires_at = null where organization_id = v_org;

  v_full := pg_temp.ins(v_org, v_grp, v_term, v_sess, v_teacher, 'broadsheet', 'draft', '{"preview":false,"learners":[]}');
  v_prev := pg_temp.ins(v_org, v_grp, v_term, v_sess, v_teacher, 'broadsheet', 'draft', '{"preview":true,"learners":[]}');
  assert pg_temp.probe(v_teacher, v_full) like 'BLOCKED%payment is required%', 'T1 an unpaid class must not get a full broadsheet';
  assert pg_temp.probe(v_teacher, pg_temp.ins(v_org, v_grp, v_term, v_sess, v_teacher, 'result_card', 'draft', '{"learners":[]}')) like 'BLOCKED%payment is required%', 'T2 an unpaid class must not get a result card';
  assert pg_temp.probe(v_teacher, v_prev) = 'ALLOWED', 'T3 an unpaid class can still get a preview';

  if v_cur is not null then
    insert into public.class_result_entitlements (organization_id, term_id, group_id, status) values (v_org, v_cur, v_grp, 'covered');
    assert pg_temp.probe(v_teacher, v_full) = 'ALLOWED', 'T4 a covered class can generate';
    assert pg_temp.probe(v_teacher, pg_temp.ins(v_org, v_grp, v_term, v_sess, v_teacher, 'result_card', 'draft', '{"learners":[]}')) = 'ALLOWED', 'T5 a covered class can get result cards';
    delete from public.class_result_entitlements where organization_id = v_org;
  end if;

  if v_plan is not null then
    execute format('update public.organizations set subscription_plan = %L, subscription_status = %L where id = %L', v_plan, 'active', v_org);
    assert pg_temp.probe(v_teacher, v_full) = 'ALLOWED', 'T6 a legacy paid plan can generate';
  end if;
end
$t$;

select 'ALL REPORT SECURITY TESTS PASSED' as result;
rollback;
