-- Super-admin views of add-ons, and monitoring records for custom domains (DNS, certificate, site response).
begin;

create table if not exists public.domain_health (
  domain_id uuid primary key references public.organization_domains(id) on delete cascade,
  status text not null check (status in ('healthy','warning','failing')),
  message text,
  dns_ok boolean not null,
  dns_detail text,
  tls_ok boolean not null,
  tls_expires_at timestamptz,
  tls_error text,
  http_status integer,
  consecutive_failures integer not null default 0,
  alerted_status text check (alerted_status in ('warning','failing')),
  checked_at timestamptz not null default now(),
  last_healthy_at timestamptz,
  first_failed_at timestamptz
);
alter table public.domain_health enable row level security;
revoke all on public.domain_health from anon, authenticated;

-- Custom domains that should be monitored: verified, active, and still covered by an add-on
create or replace function public.list_domains_to_monitor()
returns table (r_domain_id uuid, r_hostname text, r_org_id uuid, r_org_name text)
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select d.id, d.hostname, d.organization_id, coalesce(o.school_name, o.name)
    from public.organization_domains d
    join public.organizations o on o.id = d.organization_id
   where d.domain_type::text = 'custom_domain'
     and d.verification_status = 'verified'
     and d.activated_at is not null and d.deactivated_at is null
     and (not public._is_k12_org(d.organization_id) or public._addon_effective(d.organization_id, 'custom_domain'))
$$;

-- Records one check and decides whether anyone should be told (two failures in a row; warnings; recovery)
create or replace function public.record_domain_health(
  p_domain_id uuid, p_dns_ok boolean, p_dns_detail text, p_tls_ok boolean,
  p_tls_expires timestamptz, p_tls_error text, p_http_status integer)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare
  v_prev public.domain_health; v_status text; v_msg text; v_fail integer; v_alert text; v_alerted text;
begin
  select * into v_prev from public.domain_health where domain_id = p_domain_id for update;

  if not p_dns_ok then
    v_status := 'failing'; v_msg := 'DNS does not resolve (' || coalesce(p_dns_detail, 'no detail') || ')';
  elsif not p_tls_ok then
    v_status := 'failing'; v_msg := 'Certificate problem: ' || coalesce(p_tls_error, 'unknown');
  elsif p_http_status is null or p_http_status >= 400 then
    v_status := 'failing'; v_msg := 'Site did not respond correctly (HTTP ' || coalesce(p_http_status::text, 'no response') || ')';
  elsif p_tls_expires is not null and p_tls_expires < now() + interval '14 days' then
    v_status := 'warning'; v_msg := 'Certificate expires on ' || to_char(p_tls_expires, 'YYYY-MM-DD');
  else
    v_status := 'healthy'; v_msg := 'OK';
  end if;

  v_fail := case when v_status = 'failing' then coalesce(v_prev.consecutive_failures, 0) + 1 else 0 end;
  v_alerted := v_prev.alerted_status;
  v_alert := null;

  if v_status = 'failing' and v_fail >= 2 and v_alerted is distinct from 'failing' then
    v_alert := 'failing'; v_alerted := 'failing';
  elsif v_status = 'warning' and v_alerted is distinct from 'warning' then
    v_alert := 'warning'; v_alerted := 'warning';
  elsif v_status = 'healthy' and v_alerted is not null then
    v_alert := 'recovered'; v_alerted := null;
  end if;

  insert into public.domain_health as h
    (domain_id, status, message, dns_ok, dns_detail, tls_ok, tls_expires_at, tls_error, http_status,
     consecutive_failures, alerted_status, checked_at, last_healthy_at, first_failed_at)
  values
    (p_domain_id, v_status, v_msg, p_dns_ok, p_dns_detail, p_tls_ok, p_tls_expires, p_tls_error, p_http_status,
     v_fail, v_alerted, now(),
     case when v_status = 'healthy' then now() end,
     case when v_status = 'failing' then now() end)
  on conflict (domain_id) do update set
    status = excluded.status, message = excluded.message, dns_ok = excluded.dns_ok, dns_detail = excluded.dns_detail,
    tls_ok = excluded.tls_ok, tls_expires_at = excluded.tls_expires_at, tls_error = excluded.tls_error,
    http_status = excluded.http_status, consecutive_failures = excluded.consecutive_failures,
    alerted_status = excluded.alerted_status, checked_at = now(),
    last_healthy_at = case when excluded.status = 'healthy' then now() else h.last_healthy_at end,
    first_failed_at = case when excluded.status = 'failing' then coalesce(h.first_failed_at, now()) else null end;

  return jsonb_build_object('status', v_status, 'message', v_msg, 'alert_kind', v_alert, 'consecutive_failures', v_fail);
end;
$$;

-- Super-admin: every add-on across schools
create or replace function public.admin_addons_overview()
returns table (r_org_id uuid, r_org_name text, r_addon text, r_period text, r_status text,
               r_starts_at timestamptz, r_expires_at timestamptz, r_grace_ends_at timestamptz,
               r_invoice_number text, r_paid_at timestamptz, r_local_amount numeric, r_local_currency text, r_total_usd numeric,
               r_reminder_stage text, r_reminder_status text, r_reminder_at timestamptz)
language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
begin
  if not public.is_super_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select a.organization_id, coalesce(o.school_name, o.name), a.addon_key, a.billing_period,
         public._addon_status_at(a.organization_id, a.addon_key, now()),
         a.starts_at, a.expires_at,
         a.expires_at + make_interval(days => public._addon_grace_days(a.addon_key, a.billing_period)),
         i.invoice_number, i.paid_at, i.local_amount, i.local_currency, i.total_usd,
         rm.stage, rm.status, rm.claimed_at
    from public.organization_addons a
    join public.organizations o on o.id = a.organization_id
    left join public.subscription_invoices i on i.id = a.last_invoice_id
    left join lateral (
      select r.stage, r.status, r.claimed_at from public.addon_reminders r
       where r.organization_id = a.organization_id and r.addon_key = a.addon_key
       order by r.claimed_at desc limit 1
    ) rm on true
   order by a.expires_at;
end;
$$;

create or replace function public.admin_addons_summary() returns jsonb
language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
declare v jsonb;
begin
  if not public.is_super_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'active',   count(*) filter (where public._addon_status_at(a.organization_id, a.addon_key, now()) = 'active'),
    'grace',    count(*) filter (where public._addon_status_at(a.organization_id, a.addon_key, now()) = 'grace'),
    'expired',  count(*) filter (where public._addon_status_at(a.organization_id, a.addon_key, now()) = 'expired'),
    'expiring_30_days', count(*) filter (where a.expires_at > now() and a.expires_at <= now() + interval '30 days'),
    'paid_usd_30_days',  coalesce((select sum(i.total_usd) from public.subscription_invoices i where i.invoice_kind = 'addon' and i.billing_status::text = 'paid' and i.paid_at > now() - interval '30 days'), 0),
    'paid_usd_90_days',  coalesce((select sum(i.total_usd) from public.subscription_invoices i where i.invoice_kind = 'addon' and i.billing_status::text = 'paid' and i.paid_at > now() - interval '90 days'), 0),
    'paid_usd_365_days', coalesce((select sum(i.total_usd) from public.subscription_invoices i where i.invoice_kind = 'addon' and i.billing_status::text = 'paid' and i.paid_at > now() - interval '365 days'), 0)
  ) into v from public.organization_addons a;
  return v;
end;
$$;

-- Super-admin: latest health of each monitored domain
create or replace function public.admin_domain_health()
returns table (r_domain_id uuid, r_hostname text, r_org_name text, r_status text, r_message text,
               r_tls_expires_at timestamptz, r_http_status integer, r_checked_at timestamptz,
               r_consecutive_failures integer, r_first_failed_at timestamptz)
language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
begin
  if not public.is_super_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
  select h.domain_id, d.hostname, coalesce(o.school_name, o.name), h.status, h.message,
         h.tls_expires_at, h.http_status, h.checked_at, h.consecutive_failures, h.first_failed_at
    from public.domain_health h
    join public.organization_domains d on d.id = h.domain_id
    join public.organizations o on o.id = d.organization_id
   order by case h.status when 'failing' then 0 when 'warning' then 1 else 2 end, d.hostname;
end;
$$;

revoke all on function public.list_domains_to_monitor() from public, anon, authenticated;
revoke all on function public.record_domain_health(uuid,boolean,text,boolean,timestamptz,text,integer) from public, anon, authenticated;
grant execute on function public.list_domains_to_monitor() to service_role;
grant execute on function public.record_domain_health(uuid,boolean,text,boolean,timestamptz,text,integer) to service_role;

revoke all on function public.admin_addons_overview() from public, anon;
revoke all on function public.admin_addons_summary() from public, anon;
revoke all on function public.admin_domain_health() from public, anon;
grant execute on function public.admin_addons_overview() to authenticated, service_role;
grant execute on function public.admin_addons_summary() to authenticated, service_role;
grant execute on function public.admin_domain_health() to authenticated, service_role;

commit;
