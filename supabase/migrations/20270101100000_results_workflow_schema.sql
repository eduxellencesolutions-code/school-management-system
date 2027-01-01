-- Results governance, part 1: workflow tables, append-only audit trail and capability helpers.
-- No behaviour change yet: nothing reads or writes these tables until the workflow functions and the
-- per-school switch ship. Tables are read-only to signed-in users; all writes will go through server functions.
begin;

create table if not exists public.result_workflow_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  v2_enabled boolean not null default false,
  require_separate_publisher boolean not null default false,
  enabled_at timestamptz,
  enabled_by uuid references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.result_role_designations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.users(id),
  capacity text not null check (capacity in ('approver', 'publisher', 'oversight')),
  assigned_by uuid references public.users(id),
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.users(id),
  note text
);
create unique index if not exists result_role_designations_active_uq
  on public.result_role_designations (organization_id, user_id, capacity) where revoked_at is null;

create table if not exists public.result_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  group_id uuid not null references public.groups(id),
  term_id uuid not null references public.terms(id),
  session_id uuid references public.academic_sessions(id),
  request_id uuid references public.result_generation_requests(id),
  state text not null default 'scores_open' check (state in (
    'scores_open', 'generated', 'awaiting_approval', 'returned', 'approved', 'published',
    'correction_requested', 'correction_authorised', 'reopened')),
  current_report_id uuid,
  published_report_id uuid,
  version_no integer not null default 0,
  state_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, group_id, term_id)
);

alter table public.reports
  add column if not exists run_id uuid references public.result_runs(id),
  add column if not exists version_no integer,
  add column if not exists content_hash text;

do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'result_runs_current_report_fk') then
    alter table public.result_runs add constraint result_runs_current_report_fk foreign key (current_report_id) references public.reports(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'result_runs_published_report_fk') then
    alter table public.result_runs add constraint result_runs_published_report_fk foreign key (published_report_id) references public.reports(id);
  end if;
end $c$;

create table if not exists public.result_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid not null references public.result_runs(id) on delete cascade,
  report_id uuid not null references public.reports(id),
  version_no integer not null,
  content_hash text not null,
  decision text not null check (decision in ('approved', 'returned')),
  reason text,
  decided_by uuid not null references public.users(id),
  acted_as text[] not null default '{}',
  decided_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.users(id),
  voided_reason text,
  constraint result_approvals_return_reason check (decision <> 'returned' or length(btrim(coalesce(reason, ''))) > 0)
);

create table if not exists public.result_publications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid not null references public.result_runs(id) on delete cascade,
  report_id uuid not null references public.reports(id),
  version_no integer not null,
  published_by uuid not null references public.users(id),
  acted_as text[] not null default '{}',
  published_at timestamptz not null default now(),
  locked_at timestamptz not null default now(),
  student_count integer not null check (student_count >= 0),
  is_current boolean not null default true,
  superseded_at timestamptz,
  superseded_by uuid references public.result_publications(id)
);
create unique index if not exists result_publications_one_current_uq on public.result_publications (run_id) where is_current;

create table if not exists public.result_corrections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid not null references public.result_runs(id) on delete cascade,
  publication_id uuid not null references public.result_publications(id),
  reason text not null check (length(btrim(reason)) > 0),
  requested_by uuid not null references public.users(id),
  requested_at timestamptz not null default now(),
  status text not null default 'requested' check (status in ('requested', 'authorised', 'rejected', 'reopened', 'completed', 'cancelled')),
  decided_by uuid references public.users(id),
  decided_at timestamptz,
  decision_note text,
  reopened_by uuid references public.users(id),
  reopened_at timestamptz,
  completed_at timestamptz,
  new_publication_id uuid references public.result_publications(id)
);
create unique index if not exists result_corrections_one_open_uq on public.result_corrections (run_id) where status in ('requested', 'authorised', 'reopened');

create table if not exists public.result_workflow_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid references public.result_runs(id) on delete cascade,
  report_id uuid,
  event_type text not null,
  from_state text,
  to_state text,
  actor_id uuid,
  acted_as text[] not null default '{}',
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists result_workflow_events_run_idx on public.result_workflow_events (run_id, created_at);
create index if not exists result_workflow_events_org_idx on public.result_workflow_events (organization_id, created_at);

-- One row per published learner: a parent reads only their own child's row, never the whole class broadsheet.
create table if not exists public.published_learner_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  publication_id uuid not null references public.result_publications(id) on delete cascade,
  run_id uuid not null references public.result_runs(id) on delete cascade,
  learner_id uuid not null,
  group_id uuid not null,
  term_id uuid not null,
  session_id uuid,
  data jsonb not null,
  created_at timestamptz not null default now(),
  superseded_at timestamptz,
  unique (publication_id, learner_id)
);
create index if not exists published_learner_results_learner_idx on public.published_learner_results (learner_id) where superseded_at is null;

-- Capability helpers. Admin is not treated as holding every permission: approval needs an explicit designation.
create or replace function public.rw_v2_enabled(p_org uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is not null and p_org is distinct from public.get_my_org_id() then false
              else coalesce((select s.v2_enabled from public.result_workflow_settings s where s.organization_id = p_org), false) end;
$$;

create or replace function public.rw_can_view_org_history(p_org uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_org is not null and exists (
    select 1 from public.users u
     where u.id = auth.uid() and u.organization_id = p_org and coalesce(u.is_active, true)
       and (u.role::text in ('admin', 'school_admin', 'principal', 'proprietor')
            or exists (select 1 from public.result_role_designations d
                        where d.organization_id = p_org and d.user_id = u.id and d.revoked_at is null)));
$$;

create or replace function public.rw_has_capacity(p_org uuid, p_user uuid, p_capacity text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null and p_user is distinct from auth.uid() and p_org is distinct from public.get_my_org_id() then return false; end if;
  if not exists (select 1 from public.users u where u.id = p_user and u.organization_id = p_org and coalesce(u.is_active, true)) then return false; end if;
  if exists (select 1 from public.result_role_designations d
              where d.organization_id = p_org and d.user_id = p_user and d.capacity = p_capacity and d.revoked_at is null) then
    return true;
  end if;
  if p_capacity = 'publisher' then
    return exists (select 1 from public.users u where u.id = p_user and u.role::text in ('admin', 'school_admin'));
  end if;
  return false;
end $$;

create or replace function public.rw_is_class_teacher(p_user uuid, p_group uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when auth.uid() is not null and p_user is distinct from auth.uid() then false
              else exists (select 1 from public.teacher_assignments ta
                            where ta.teacher_id = p_user and ta.class_id = p_group
                              and ta.role = 'class_teacher' and coalesce(ta.is_active, true)) end;
$$;

revoke all on function public.rw_v2_enabled(uuid), public.rw_can_view_org_history(uuid),
  public.rw_has_capacity(uuid, uuid, text), public.rw_is_class_teacher(uuid, uuid) from public, anon;
grant execute on function public.rw_v2_enabled(uuid), public.rw_can_view_org_history(uuid),
  public.rw_has_capacity(uuid, uuid, text), public.rw_is_class_teacher(uuid, uuid) to authenticated, service_role;

-- Protection: deletes are refused (cascades from a deleted school still work); audit rows are append-only;
-- approvals and publications may only change their void / superseded fields.
create or replace function public.rw_block_delete() returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() > 1 then return old; end if;
  raise exception 'Results workflow records cannot be deleted' using errcode = '42501';
end $$;

create or replace function public.rw_events_append_only() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  raise exception 'The results audit trail is append-only' using errcode = '42501';
end $$;

create or replace function public.rw_protect_approvals() returns trigger language plpgsql as $$
begin
  if old.voided_at is not null then
    raise exception 'A voided approval cannot be changed' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'voided_at' - 'voided_by' - 'voided_reason') is distinct from (to_jsonb(old) - 'voided_at' - 'voided_by' - 'voided_reason') then
    raise exception 'An approval record cannot be edited; it can only be voided' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.rw_protect_publications() returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - 'is_current' - 'superseded_at' - 'superseded_by') is distinct from (to_jsonb(old) - 'is_current' - 'superseded_at' - 'superseded_by') then
    raise exception 'A publication record cannot be edited; it can only be superseded' using errcode = '42501';
  end if;
  return new;
end $$;

do $tr$
declare t text;
begin
  foreach t in array array['result_workflow_settings', 'result_role_designations', 'result_runs', 'result_approvals',
                           'result_publications', 'result_corrections', 'published_learner_results'] loop
    execute format('drop trigger if exists rw_no_delete on public.%I', t);
    execute format('create trigger rw_no_delete before delete on public.%I for each row execute function public.rw_block_delete()', t);
  end loop;
end $tr$;

drop trigger if exists rw_events_append_only on public.result_workflow_events;
create trigger rw_events_append_only before update or delete on public.result_workflow_events
  for each row execute function public.rw_events_append_only();
drop trigger if exists rw_protect_approvals on public.result_approvals;
create trigger rw_protect_approvals before update on public.result_approvals
  for each row execute function public.rw_protect_approvals();
drop trigger if exists rw_protect_publications on public.result_publications;
create trigger rw_protect_publications before update on public.result_publications
  for each row execute function public.rw_protect_publications();

-- Row security and read-only grants (writes happen only through server functions).
do $rls$
declare t text;
begin
  foreach t in array array['result_workflow_settings', 'result_role_designations', 'result_runs', 'result_approvals',
                           'result_publications', 'result_corrections', 'result_workflow_events', 'published_learner_results'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $rls$;

drop policy if exists rw_settings_read on public.result_workflow_settings;
create policy rw_settings_read on public.result_workflow_settings for select to authenticated
  using (organization_id = public.get_my_org_id());

drop policy if exists rw_designations_read on public.result_role_designations;
create policy rw_designations_read on public.result_role_designations for select to authenticated
  using (organization_id = public.get_my_org_id() and (user_id = auth.uid() or public.rw_can_view_org_history(organization_id)));

drop policy if exists rw_runs_read on public.result_runs;
create policy rw_runs_read on public.result_runs for select to authenticated
  using (organization_id = public.get_my_org_id()
         and (public.rw_can_view_org_history(organization_id) or group_id in (select public.get_my_assigned_class_ids())));

drop policy if exists rw_approvals_read on public.result_approvals;
create policy rw_approvals_read on public.result_approvals for select to authenticated
  using (run_id in (select id from public.result_runs));

drop policy if exists rw_publications_read on public.result_publications;
create policy rw_publications_read on public.result_publications for select to authenticated
  using (run_id in (select id from public.result_runs));

drop policy if exists rw_corrections_read on public.result_corrections;
create policy rw_corrections_read on public.result_corrections for select to authenticated
  using (run_id in (select id from public.result_runs));

drop policy if exists rw_events_read on public.result_workflow_events;
create policy rw_events_read on public.result_workflow_events for select to authenticated
  using ((run_id is null and organization_id = public.get_my_org_id() and public.rw_can_view_org_history(organization_id))
         or run_id in (select id from public.result_runs));

drop policy if exists rw_learner_results_read on public.published_learner_results;
create policy rw_learner_results_read on public.published_learner_results for select to authenticated
  using ((organization_id = public.get_my_org_id()
          and (public.rw_can_view_org_history(organization_id) or group_id in (select public.get_my_assigned_class_ids())))
         or (superseded_at is null and learner_id in (select public.get_my_linked_learner_ids())));

commit;
