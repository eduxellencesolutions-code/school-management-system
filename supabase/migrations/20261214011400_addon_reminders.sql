-- Renewal reminders: 30, 14 and 7 days before expiry, on expiry, mid-grace and 3 days before grace ends.
-- The database decides what is due and records every claim; the app only sends the emails.
begin;

create table if not exists public.addon_reminders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  addon_key text not null,
  expires_at timestamptz not null,
  stage text not null check (stage in ('pre_30','pre_14','pre_7','expired','grace_mid','grace_final')),
  status text not null default 'claimed' check (status in ('claimed','sent','failed')),
  attempts integer not null default 1,
  last_error text,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (organization_id, addon_key, expires_at, stage)
);
alter table public.addon_reminders enable row level security;
revoke all on public.addon_reminders from anon, authenticated;

create or replace function public.claim_addon_reminders(p_limit integer default 50)
returns table (r_reminder_id uuid, r_org_id uuid, r_org_name text, r_addon text, r_stage text,
               r_expires_at timestamptz, r_grace_ends_at timestamptz, r_email text, r_name text)
language plpgsql security definer set search_path to 'public','pg_temp' as $$
begin
  return query
  with live as (
    select a.organization_id, a.addon_key, a.billing_period, a.expires_at,
           a.expires_at + make_interval(days => public._addon_grace_days(a.addon_key, a.billing_period)) as grace_ends
      from public.organization_addons a
     where now() < a.expires_at + make_interval(days => public._addon_grace_days(a.addon_key, a.billing_period))
       and not (a.addon_key = 'custom_domain'
                and public._addon_status_at(a.organization_id, 'white_label', now()) = 'active')
  ), stages as (
    select l.*, s.stage, s.trigger_at
      from live l
      cross join lateral (values
        ('pre_30',      l.expires_at - interval '30 days'),
        ('pre_14',      l.expires_at - interval '14 days'),
        ('pre_7',       l.expires_at - interval '7 days'),
        ('expired',     l.expires_at),
        ('grace_mid',   l.expires_at + (l.grace_ends - l.expires_at) / 2),
        ('grace_final', l.grace_ends - interval '3 days')
      ) as s(stage, trigger_at)
     where s.trigger_at <= now()
  ), latest as (
    select distinct on (st.organization_id, st.addon_key) st.*
      from stages st
     order by st.organization_id, st.addon_key, st.trigger_at desc
  ), due as (
    select l.*
      from latest l
      left join public.addon_reminders ar
        on ar.organization_id = l.organization_id and ar.addon_key = l.addon_key
       and ar.expires_at = l.expires_at and ar.stage = l.stage
     where ar.id is null
        or (ar.status <> 'sent' and ar.attempts < 3 and ar.claimed_at < now() - interval '30 minutes')
     limit p_limit
  ), claimed as (
    insert into public.addon_reminders (organization_id, addon_key, expires_at, stage, status, attempts, claimed_at)
    select d.organization_id, d.addon_key, d.expires_at, d.stage, 'claimed', 1, now() from due d
    on conflict (organization_id, addon_key, expires_at, stage) do update
      set status = 'claimed', attempts = public.addon_reminders.attempts + 1, claimed_at = now()
      where public.addon_reminders.status <> 'sent'
        and public.addon_reminders.attempts < 3
        and public.addon_reminders.claimed_at < now() - interval '30 minutes'
    returning id, organization_id, addon_key, expires_at, stage
  )
  select c.id, c.organization_id, coalesce(o.school_name, o.name), c.addon_key, c.stage,
         c.expires_at, d.grace_ends, u.email, u.name
    from claimed c
    join due d on d.organization_id = c.organization_id and d.addon_key = c.addon_key
              and d.expires_at = c.expires_at and d.stage = c.stage
    join public.organizations o on o.id = c.organization_id
    join public.users u on u.organization_id = c.organization_id
     and u.role::text in ('proprietor','admin','school_admin','principal')
     and coalesce(u.is_active, true) and u.email is not null;
end;
$$;

create or replace function public.mark_addon_reminder(p_id uuid, p_ok boolean, p_error text default null)
returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v public.addon_reminders;
begin
  select * into v from public.addon_reminders where id = p_id for update;
  if v.id is null or v.status = 'sent' then return; end if;
  if p_ok then
    update public.addon_reminders set status = 'sent', sent_at = now(), last_error = null where id = p_id;
    perform public._log_addon_event(v.organization_id, v.addon_key, 'reminder_sent', null,
      jsonb_build_object('stage', v.stage, 'expires_at', v.expires_at));
  else
    update public.addon_reminders set status = 'failed', last_error = left(coalesce(p_error, 'unknown'), 300) where id = p_id;
  end if;
end;
$$;

revoke all on function public.claim_addon_reminders(integer) from public, anon, authenticated;
revoke all on function public.mark_addon_reminder(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.claim_addon_reminders(integer) to service_role;
grant execute on function public.mark_addon_reminder(uuid, boolean, text) to service_role;

commit;
