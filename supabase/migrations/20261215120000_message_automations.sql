-- Automatic messages: result published, absence, fee reminders. Events are captured by triggers that can never block the
-- original action, then sent by a scheduled job.
begin;

create table if not exists public.message_automation_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  results_enabled boolean not null default false,
  absence_parent_enabled boolean not null default false,
  absence_staff_enabled boolean not null default false,
  fee_enabled boolean not null default false,
  absence_staff_roles text[] not null default array['principal','proprietor'],
  templates jsonb not null default '{}'::jsonb,
  paused_reason text,
  paused_at timestamptz,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint mas_roles_ck check (absence_staff_roles <@ array['principal','proprietor','admin','school_admin']::text[])
);

alter table public.message_automation_settings enable row level security;

drop policy if exists mas_select on public.message_automation_settings;
create policy mas_select on public.message_automation_settings for select to authenticated
  using (organization_id = public.get_my_org_id());

drop policy if exists mas_write on public.message_automation_settings;
create policy mas_write on public.message_automation_settings for all to authenticated
  using (organization_id = public.get_my_org_id()
         and public.get_my_role()::text in ('proprietor','admin','school_admin','principal'))
  with check (organization_id = public.get_my_org_id()
         and public.get_my_role()::text in ('proprietor','admin','school_admin','principal'));

create table if not exists public.message_automation_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  trigger_type text not null check (trigger_type in ('result_published','absence','fee_reminder')),
  dedupe_key text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','processing','done','skipped','failed')),
  attempts integer not null default 0,
  queued_count integer not null default 0,
  note text,
  run_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create unique index if not exists message_automation_events_dedupe_uidx on public.message_automation_events (organization_id, dedupe_key);
create index if not exists message_automation_events_status_idx on public.message_automation_events (status, run_after);

alter table public.message_automation_events enable row level security;
revoke all on table public.message_automation_events from anon, authenticated;
grant all on table public.message_automation_events to service_role;

create or replace function public.claim_automation_events(p_limit integer default 100, p_org uuid default null)
returns setof public.message_automation_events
language plpgsql security definer set search_path to 'public','pg_temp' as $$
begin
  return query
  with c as (
    select e.id from public.message_automation_events e
    where (p_org is null or e.organization_id = p_org)
      and ((e.status = 'pending' and e.run_after <= now())
        or (e.status = 'processing' and e.processed_at < now() - interval '15 minutes'))
    order by e.created_at
    limit greatest(least(coalesce(p_limit, 100), 500), 1)
    for update skip locked
  )
  update public.message_automation_events e
     set status = 'processing', processed_at = now()
    from c where e.id = c.id
  returning e.*;
end;
$$;

-- Fee reminder events: 7 days before the due date, on it, and 7 days after, with 2 days of grace if a run is missed.
create or replace function public.enqueue_fee_reminder_events(p_today date default current_date)
returns integer
language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_n integer;
begin
  with ins as (
    insert into public.message_automation_events (organization_id, trigger_type, dedupe_key, payload)
    select le.organization_id, 'fee_reminder', 'fee:' || fr.id || ':' || s.stage,
           jsonb_build_object('fee_record_id', fr.id, 'learner_id', fr.learner_id, 'term_id', fr.term_id, 'stage', s.stage)
    from public.fee_records fr
    join public.learners le on le.id = fr.learner_id and le.is_active
    join public.message_automation_settings st on st.organization_id = le.organization_id and st.fee_enabled
    cross join lateral (values ('before_7', fr.due_date - 7), ('due', fr.due_date), ('overdue_7', fr.due_date + 7)) as s(stage, d)
    where fr.due_date is not null
      and coalesce(fr.total_expected, 0) - coalesce(fr.total_paid, 0) > 0
      and p_today >= s.d and p_today <= s.d + 2
    on conflict (organization_id, dedupe_key) do nothing
    returning 1
  )
  select count(*) into v_n from ins;
  return v_n;
end;
$$;

create or replace function public.trg_report_published_event()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_was text;
begin
  begin
    if tg_op = 'UPDATE' then v_was := old.report_status; end if;
    if new.report_status = 'published' and v_was is distinct from 'published'
       and new.term_id is not null and (new.group_id is not null or new.learner_id is not null)
       and exists (select 1 from public.message_automation_settings s where s.organization_id = new.organization_id and s.results_enabled) then
      insert into public.message_automation_events (organization_id, trigger_type, dedupe_key, payload, run_after)
      values (new.organization_id, 'result_published',
              'result:' || new.term_id || ':' || coalesce(new.learner_id::text, new.group_id::text),
              jsonb_build_object('report_id', new.id, 'term_id', new.term_id, 'group_id', new.group_id, 'learner_id', new.learner_id),
              now() + interval '15 minutes')
      on conflict (organization_id, dedupe_key) do nothing;
    end if;
  exception when others then
    null; -- publishing must never fail because of messaging
  end;
  return new;
end;
$$;

drop trigger if exists trg_report_published_event on public.reports;
create trigger trg_report_published_event
  after insert or update of report_status on public.reports
  for each row execute function public.trg_report_published_event();

create or replace function public.trg_attendance_absence_event()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $$
begin
  begin
    if lower(btrim(coalesce(new.status, ''))) = 'absent' and new.learner_id is not null
       and exists (select 1 from public.message_automation_settings s
                   where s.organization_id = new.organization_id and (s.absence_parent_enabled or s.absence_staff_enabled)) then
      insert into public.message_automation_events (organization_id, trigger_type, dedupe_key, payload)
      values (new.organization_id, 'absence', 'absent:' || new.learner_id || ':' || new.date,
              jsonb_build_object('record_id', new.id, 'learner_id', new.learner_id, 'group_id', new.group_id, 'date', new.date))
      on conflict (organization_id, dedupe_key) do nothing;
    end if;
  exception when others then
    null; -- marking attendance must never fail because of messaging
  end;
  return new;
end;
$$;

drop trigger if exists trg_attendance_absence_event on public.attendance_records;
create trigger trg_attendance_absence_event
  after insert or update of status on public.attendance_records
  for each row execute function public.trg_attendance_absence_event();

-- Recipient lookup now also returns each learner's id.
create or replace function public.message_recipients(
  p_org uuid, p_contact_ids uuid[] default null, p_group_ids uuid[] default null, p_limit integer default 2000)
returns table (contact_id uuid, phone_e164 text, display_name text, learners jsonb)
language sql stable security definer set search_path to 'public','pg_temp' as $$
  with l as (
    select public.normalize_phone_e164(le.guardian_phone) as phone,
           le.group_id as gid,
           jsonb_build_object('id', le.id, 'n', btrim(concat_ws(' ', le.first_name, le.last_name)), 'g', le.group_id, 'gn', g.name) as j
    from public.learners le
    left join public.groups g on g.id = le.group_id
    where le.organization_id = p_org and le.is_active
  ), agg as (
    select phone,
           jsonb_agg(j order by j->>'n') as learners,
           array_remove(array_agg(distinct gid), null) as gids
    from l where phone is not null group by phone
  )
  select c.id, c.phone_e164, c.display_name, coalesce(a.learners, '[]'::jsonb)
  from public.contacts c
  left join agg a on a.phone = c.phone_e164
  where c.organization_id = p_org and c.is_active
    and (p_contact_ids is null or c.id = any(p_contact_ids))
    and (p_group_ids is null or a.gids && p_group_ids)
  order by c.display_name, c.id
  limit greatest(least(coalesce(p_limit, 2000), 5000), 1);
$$;

revoke all on function public.claim_automation_events(integer, uuid) from public, anon, authenticated;
revoke all on function public.enqueue_fee_reminder_events(date) from public, anon, authenticated;
grant execute on function public.claim_automation_events(integer, uuid) to service_role;
grant execute on function public.enqueue_fee_reminder_events(date) to service_role;

commit;
