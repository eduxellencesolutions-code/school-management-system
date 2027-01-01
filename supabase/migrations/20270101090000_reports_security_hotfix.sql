-- Reports security hotfix.
-- (A) A preview, or a direct API insert, can no longer bypass class payment. Payment is now checked in the database.
-- (B) Report status can only move along the approved path, approval and publication records cannot be forged,
--     published and archived content is frozen, and an archived report can only be restored if it was genuinely
--     approved and published. Applies to all school report types, direct API callers only (server functions and the
--     service role are unaffected).
-- (C) Principals can read classes in their own school, which row security needs before they can approve a report.
-- Already applied by hand from the editor on 2027-01-01. Safe to re-run.
begin;

-- 1. Status / provenance / frozen-content guard (direct API callers only; applies to all report types)
create or replace function public.guard_broadsheet_report_transition()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_admin boolean;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.organization_id is null then return new; end if;
  if public.is_super_admin() then return new; end if;

  select u.role::text into v_role from public.users u where u.id = v_uid;
  v_admin := coalesce(v_role in ('admin', 'school_admin'), false);

  if tg_op = 'INSERT' then
    if new.report_status is distinct from 'draft'
       or new.approved_by is not null or new.approved_at is not null
       or new.published_by is not null or new.published_at is not null
       or new.submitted_by is not null or new.submitted_at is not null
       or coalesce(new.locked, false) then
      raise exception 'REPORT_GUARD: a new report must start as an unapproved, unpublished draft' using errcode = '42501';
    end if;
    return new;
  end if;

  if coalesce(old.report_data->>'preview', 'false') = 'true' then
    if coalesce(new.report_data->>'preview', 'false') <> 'true' then
      raise exception 'REPORT_GUARD: a preview cannot become a full result; generate the class result after payment' using errcode = '42501';
    end if;
    if new.report_status is distinct from old.report_status and new.report_status not in ('draft', 'archived') then
      raise exception 'REPORT_GUARD: a preview cannot be submitted, approved or published' using errcode = '42501';
    end if;
  end if;

  if old.report_status in ('published', 'archived') or coalesce(old.locked, false) then
    if new.report_data is distinct from old.report_data
       or new.student_remarks is distinct from old.student_remarks
       or new.organization_id is distinct from old.organization_id
       or new.group_id is distinct from old.group_id
       or new.term_id is distinct from old.term_id
       or new.session_id is distinct from old.session_id
       or new.learner_id is distinct from old.learner_id
       or new.type is distinct from old.type then
      raise exception 'REPORT_GUARD: published or archived results are locked; use the correction process' using errcode = '42501';
    end if;
  end if;

  if new.report_status is distinct from old.report_status then
    if old.report_status = 'archived' then
      if new.report_status <> 'published' then
        raise exception 'REPORT_GUARD: archived results cannot be reopened for editing' using errcode = '42501';
      end if;
      if not v_admin then
        raise exception 'REPORT_GUARD: only an administrator can restore an archived result' using errcode = '42501';
      end if;
      if old.approved_by is null or old.approved_at is null or old.published_by is null or old.published_at is null then
        raise exception 'REPORT_GUARD: this result was never approved and published, so it cannot be restored as published' using errcode = '42501';
      end if;
    elsif new.report_status = 'submitted' then
      if old.report_status = 'draft' then
        if not exists (select 1 from public.teacher_assignments ta
                       where ta.teacher_id = v_uid and ta.class_id = old.group_id
                         and ta.role = 'class_teacher' and coalesce(ta.is_active, true)) then
          raise exception 'REPORT_GUARD: only the class teacher can submit this report' using errcode = '42501';
        end if;
        new.submitted_by := v_uid; new.submitted_at := now();
      elsif old.report_status = 'published' then
        if not v_admin then
          raise exception 'REPORT_GUARD: only an administrator can unpublish' using errcode = '42501';
        end if;
        new.published_by := null; new.published_at := null;
      else
        raise exception 'REPORT_GUARD: invalid status change to submitted' using errcode = '42501';
      end if;
    elsif new.report_status = 'approved' then
      if old.report_status <> 'submitted' or v_role is distinct from 'principal' then
        raise exception 'REPORT_GUARD: only the principal can approve a submitted report' using errcode = '42501';
      end if;
      new.approved_by := v_uid; new.approved_at := now();
    elsif new.report_status = 'published' then
      if old.report_status <> 'approved' or not v_admin then
        raise exception 'REPORT_GUARD: only an administrator can publish, and only an approved report' using errcode = '42501';
      end if;
      new.published_by := v_uid; new.published_at := now();
    elsif new.report_status = 'archived' then
      if not v_admin then
        raise exception 'REPORT_GUARD: only an administrator can archive' using errcode = '42501';
      end if;
    end if;
  end if;

  if (new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at)
     and not (new.report_status = 'approved' and old.report_status is distinct from 'approved') then
    raise exception 'REPORT_GUARD: approval records cannot be edited directly' using errcode = '42501';
  end if;
  if (new.published_by is distinct from old.published_by or new.published_at is distinct from old.published_at)
     and not (new.report_status = 'published' and old.report_status is distinct from 'published')
     and not (new.report_status = 'submitted' and old.report_status = 'published') then
    raise exception 'REPORT_GUARD: publication records cannot be edited directly' using errcode = '42501';
  end if;
  if (new.submitted_by is distinct from old.submitted_by or new.submitted_at is distinct from old.submitted_at)
     and not (new.report_status = 'submitted' and old.report_status = 'draft') then
    raise exception 'REPORT_GUARD: submission records cannot be edited directly' using errcode = '42501';
  end if;

  return new;
end
$fn$;

drop trigger if exists trg_report_guard_v1 on public.reports;
create trigger trg_report_guard_v1
before insert or update on public.reports
for each row execute function public.guard_broadsheet_report_transition();

-- 2. Server-side class payment rule (mirrors src/lib/billing/classGate.ts + resultGate.ts + engine.hasActiveResultAccess)
create or replace function public.report_generation_allowed(p_org uuid, p_group uuid, p_term uuid)
returns boolean
language plpgsql stable security definer
set search_path = public, pg_temp
as $fn$
declare o record; v_exp timestamptz; v_grace numeric;
begin
  if p_org is distinct from public.get_my_org_id() and not public.is_super_admin() then return false; end if;
  select type::text as type, subscription_plan::text as plan, subscription_status::text as status,
         subscription_expires_at, grace_period_ends_at
    into o from public.organizations where id = p_org;
  if not found then return false; end if;
  if o.type <> 'school' then return true; end if;
  if public.class_result_access(p_org, p_group, null) then return true; end if;
  if o.plan is not null and o.plan not in ('free', 'founding_500') and (
       (o.status in ('active', 'trial') and (o.subscription_expires_at is null or o.subscription_expires_at > now()))
    or (o.status = 'grace_period' and (o.grace_period_ends_at is null or o.grace_period_ends_at > now()))) then
    return true;
  end if;
  if exists (select 1 from public.subscription_invoices
             where organization_id = p_org and billing_status = 'paid' and access_until > now()) then
    return true;
  end if;
  select promo_expires_at into v_exp from public.founding500_enrollments
   where organization_id = p_org and status = 'active' and promo_expires_at is not null limit 1;
  if v_exp is not null then
    begin
      select coalesce(nullif(trim(both '"' from value::text), ''), '30')::numeric into v_grace
        from public.pricing_config where key = 'result_grace_days';
    exception when others then v_grace := 30; end;
    v_grace := coalesce(v_grace, 30);
    if v_exp + make_interval(days => v_grace::int) > now() then return true; end if;
  end if;
  return false;
end
$fn$;

create or replace function public.guard_report_payment()
returns trigger language plpgsql
set search_path = public, pg_temp
as $fn$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.organization_id is null then return new; end if;
  if new.type::text = 'broadsheet' and coalesce(new.report_data->>'preview', 'false') = 'true' then return new; end if;
  if public.is_super_admin() then return new; end if;
  if not public.report_generation_allowed(new.organization_id, new.group_id, new.term_id) then
    raise exception 'REPORT_GUARD: payment is required before this class result can be generated' using errcode = '42501';
  end if;
  return new;
end
$fn$;

drop trigger if exists trg_report_guard_v2_payment on public.reports;
create trigger trg_report_guard_v2_payment before insert on public.reports
for each row execute function public.guard_report_payment();

-- 3. Principals must be able to read classes in their own school (required for report approval under RLS)
drop policy if exists groups_select_principal on public.groups;
create policy groups_select_principal on public.groups for select
  using (organization_id = public.get_my_org_id() and public.get_my_role() = 'principal');

commit;
