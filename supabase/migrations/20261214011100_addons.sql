-- Add-ons: Custom Domain ($25/year) and White-Label ($75/year or $30/term), prices in USD, configurable.
-- Additive. Reuses subscription_invoices, the existing gateway webhooks, forbid_mutation(), and BILLING roles.
-- Expiry never deletes or changes school branding or domain rows: state is computed from dates.
begin;

-- 1. Catalog (configurable price and grace period)
create table if not exists public.addon_catalog (
  addon_key text not null check (addon_key in ('custom_domain','white_label')),
  billing_period text not null check (billing_period in ('annual','term')),
  label text not null,
  price_usd numeric(10,2) not null check (price_usd >= 0),
  grace_days integer not null default 30 check (grace_days >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (addon_key, billing_period)
);
insert into public.addon_catalog (addon_key, billing_period, label, price_usd) values
  ('custom_domain','annual','Custom domain',25),
  ('white_label','annual','White-label',75),
  ('white_label','term','White-label (per term)',30)
on conflict (addon_key, billing_period) do nothing;

-- 2. What each school owns (one row per school and add-on; renewals update the same row)
create table if not exists public.organization_addons (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  addon_key text not null check (addon_key in ('custom_domain','white_label')),
  billing_period text not null check (billing_period in ('annual','term')),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  last_invoice_id uuid references public.subscription_invoices(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, addon_key)
);

-- 3. Audit trail (append-only; no foreign key so it outlives anything)
create table if not exists public.addon_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  addon_key text not null,
  event_type text not null check (event_type in
    ('purchased','renewed','restored','payment_no_extension','config_changed','reminder_sent','expired')),
  invoice_id uuid,
  actor_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists addon_events_org_idx on public.addon_events (organization_id, created_at desc);
drop trigger if exists trg_addon_events_append_only on public.addon_events;
create trigger trg_addon_events_append_only before update or delete on public.addon_events
  for each row execute function public.forbid_mutation();

-- 4. Invoices: add-on invoices share subscription_invoices (same gateways, FX lock, immutability, disputes)
alter table public.subscription_invoices
  add column if not exists invoice_kind text not null default 'subscription',
  add column if not exists addon_key text,
  add column if not exists addon_period text;
alter table public.subscription_invoices alter column snapshot_id drop not null;
alter table public.subscription_invoices drop constraint if exists subscription_invoices_kind_check;
alter table public.subscription_invoices add constraint subscription_invoices_kind_check check (
  (invoice_kind = 'subscription' and snapshot_id is not null)
  or (invoice_kind = 'addon' and addon_key in ('custom_domain','white_label') and addon_period in ('annual','term'))
);

-- 5. Row security
alter table public.addon_catalog enable row level security;
alter table public.organization_addons enable row level security;
alter table public.addon_events enable row level security;
revoke all on public.addon_catalog, public.organization_addons, public.addon_events from anon, authenticated;
grant select on public.addon_catalog, public.organization_addons, public.addon_events to authenticated;

create or replace function public.is_billing_admin() returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select exists (select 1 from public.users u where u.id = auth.uid()
                  and u.role::text in ('proprietor','admin','school_admin','principal'))
$$;
revoke all on function public.is_billing_admin() from public, anon;
grant execute on function public.is_billing_admin() to authenticated, service_role;

create or replace function public.can_manage_domains() returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select exists (select 1 from public.users u join public.organizations o on o.id = u.organization_id
                  where u.id = auth.uid()
                    and (u.role::text = 'admin'
                         or (o.type::text = 'school' and u.role::text in ('proprietor','school_admin','principal'))))
$$;
revoke all on function public.can_manage_domains() from public, anon;
grant execute on function public.can_manage_domains() to authenticated, service_role;

drop policy if exists addon_catalog_read on public.addon_catalog;
create policy addon_catalog_read on public.addon_catalog for select to authenticated using (true);
drop policy if exists organization_addons_read on public.organization_addons;
create policy organization_addons_read on public.organization_addons for select to authenticated
  using (organization_id = public.get_my_org_id() and public.is_billing_admin());
drop policy if exists addon_events_read on public.addon_events;
create policy addon_events_read on public.addon_events for select to authenticated
  using (organization_id = public.get_my_org_id() and public.is_billing_admin());

-- 6. State, computed from dates only (internal; not callable by browsers)
create or replace function public._is_k12_org(p_org uuid) returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select exists (select 1 from public.organizations where id = p_org and type::text = 'school')
$$;

create or replace function public._addon_grace_days(p_addon text, p_period text) returns integer
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select coalesce((select c.grace_days from public.addon_catalog c
                    where c.addon_key = p_addon and c.billing_period = p_period), 30)
$$;

create or replace function public._addon_status_at(p_org uuid, p_addon text, p_at timestamptz) returns text
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select case
           when a.id is null then 'none'
           when p_at < a.expires_at then 'active'
           when p_at < a.expires_at + make_interval(days => public._addon_grace_days(a.addon_key, a.billing_period)) then 'grace'
           else 'expired'
         end
    from (select 1) x
    left join public.organization_addons a on a.organization_id = p_org and a.addon_key = p_addon
$$;

create or replace function public._addon_effective_at(p_org uuid, p_addon text, p_at timestamptz) returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select case p_addon
           when 'white_label' then public._addon_status_at(p_org, 'white_label', p_at) in ('active','grace')
           when 'custom_domain' then public._addon_status_at(p_org, 'custom_domain', p_at) in ('active','grace')
                                  or public._addon_status_at(p_org, 'white_label', p_at) in ('active','grace')
           else false
         end
$$;

create or replace function public._addon_effective(p_org uuid, p_addon text) returns boolean
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select public._addon_effective_at(p_org, p_addon, now())
$$;

create or replace function public._log_addon_event(p_org uuid, p_addon text, p_type text, p_invoice uuid, p_details jsonb)
returns void language sql security definer set search_path to 'public','pg_temp' as $$
  insert into public.addon_events (organization_id, addon_key, event_type, invoice_id, details)
  values (p_org, p_addon, p_type, p_invoice, coalesce(p_details, '{}'::jsonb))
$$;

revoke all on function public._is_k12_org(uuid), public._addon_grace_days(text,text),
  public._addon_status_at(uuid,text,timestamptz), public._addon_effective_at(uuid,text,timestamptz),
  public._addon_effective(uuid,text), public._log_addon_event(uuid,text,text,uuid,jsonb)
  from public, anon, authenticated;
grant execute on function public._is_k12_org(uuid), public._addon_grace_days(text,text),
  public._addon_status_at(uuid,text,timestamptz), public._addon_effective_at(uuid,text,timestamptz),
  public._addon_effective(uuid,text), public._log_addon_event(uuid,text,text,uuid,jsonb) to service_role;

-- What a school administrator sees on the dashboard
create or replace function public.get_my_addons()
returns table (addon text, period text, status text, starts_at timestamptz, expires_at timestamptz,
               grace_ends_at timestamptz, included_via text)
language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
declare v_org uuid := public.get_my_org_id();
begin
  if v_org is null or not public.is_billing_admin() then return; end if;
  return query
  select k.key, a.billing_period, public._addon_status_at(v_org, k.key, now()), a.starts_at, a.expires_at,
         case when a.id is null then null
              else a.expires_at + make_interval(days => public._addon_grace_days(a.addon_key, a.billing_period)) end,
         case when k.key = 'custom_domain'
                   and public._addon_status_at(v_org, 'white_label', now()) in ('active','grace')
              then 'white_label' end
    from (values ('custom_domain'), ('white_label')) as k(key)
    left join public.organization_addons a on a.organization_id = v_org and a.addon_key = k.key;
end;
$$;
revoke all on function public.get_my_addons() from public, anon;
grant execute on function public.get_my_addons() to authenticated, service_role;

-- 7. Paying an add-on invoice (called from apply_webhook_payment; server only)
create or replace function public.apply_addon_payment(
  p_webhook_id uuid, p_invoice_id uuid, p_gateway text, p_gateway_ref text,
  p_amount numeric, p_currency text, p_event_type text, p_details jsonb)
returns table (r_already boolean, r_invoice uuid, r_status text)
language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare
  v_inv public.subscription_invoices; v_cur public.organization_addons;
  v_expected numeric; v_expected_cur text; v_tol constant numeric := 0.005;
  v_start timestamptz; v_end timestamptz; v_event text; v_late boolean; v_was text;
begin
  select * into v_inv from public.subscription_invoices where id = p_invoice_id for update;

  if p_gateway = 'polar' then v_expected := v_inv.total_usd; v_expected_cur := 'USD';
  else v_expected := v_inv.local_amount; v_expected_cur := v_inv.local_currency; end if;

  if upper(v_expected_cur) <> upper(p_currency) then
    update public.payment_webhooks set processing_error = 'Currency mismatch: expected ' || v_expected_cur || ', got ' || p_currency where id = p_webhook_id;
    perform public._k12_payment_flag(v_inv.organization_id, 'addon_currency_mismatch', p_details);
    return query select false, v_inv.id, 'currency_mismatch'; return;
  end if;
  if p_amount < v_expected * (1 - v_tol) then
    update public.payment_webhooks set processing_error = 'Amount too low: expected ' || v_expected::text || ', got ' || p_amount::text where id = p_webhook_id;
    perform public._k12_payment_flag(v_inv.organization_id, 'addon_amount_too_low', p_details);
    return query select false, v_inv.id, 'amount_too_low'; return;
  end if;
  if p_event_type not in ('charge.success','charge.completed','checkout.completed','payment.success','order.paid') then
    update public.payment_webhooks set processed = true, processed_at = now() where id = p_webhook_id;
    return query select false, v_inv.id, v_inv.billing_status::text; return;
  end if;
  if v_inv.billing_status::text = 'paid' then
    update public.payment_webhooks set processed = true, processed_at = now() where id = p_webhook_id;
    return query select true, v_inv.id, 'paid'; return;
  end if;
  if v_inv.billing_status::text not in ('quoted','pending_payment','expired') then
    update public.payment_webhooks set processing_error = 'Invoice not payable: status ' || v_inv.billing_status::text where id = p_webhook_id;
    perform public._k12_payment_flag(v_inv.organization_id, 'addon_invoice_not_payable', p_details);
    return query select false, v_inv.id, 'invoice_not_payable'; return;
  end if;

  v_late := v_inv.validity_until < now();
  update public.subscription_invoices
     set billing_status = 'paid', paid_at = now(), updated_at = now(),
         gateway_metadata = case when v_late then gateway_metadata || jsonb_build_object('late_payment', true) else gateway_metadata end
   where id = v_inv.id;

  select * into v_cur from public.organization_addons
   where organization_id = v_inv.organization_id and addon_key = v_inv.addon_key for update;
  v_was := public._addon_status_at(v_inv.organization_id, v_inv.addon_key, now());

  -- Renewing while active or in grace continues from the old expiry; after grace a new period starts now.
  if v_cur.id is not null and v_was in ('active','grace') then v_start := v_cur.expires_at; else v_start := now(); end if;

  if v_inv.addon_period = 'annual' then
    v_end := v_start + interval '12 months';
  else
    v_end := v_inv.covers_until;
    if v_end is null or v_end <= now() then
      perform public._k12_payment_flag(v_inv.organization_id, 'addon_term_coverage_missing', p_details);
      perform public._log_addon_event(v_inv.organization_id, v_inv.addon_key, 'payment_no_extension', v_inv.id, p_details);
      update public.payment_webhooks set processed = true, processed_at = now() where id = p_webhook_id;
      return query select false, v_inv.id, 'paid'; return;
    end if;
  end if;

  if v_cur.id is not null and v_end <= v_cur.expires_at then
    perform public._k12_payment_flag(v_inv.organization_id, 'addon_already_covered_refund_candidate', p_details);
    perform public._log_addon_event(v_inv.organization_id, v_inv.addon_key, 'payment_no_extension', v_inv.id, p_details);
    update public.payment_webhooks set processed = true, processed_at = now() where id = p_webhook_id;
    return query select false, v_inv.id, 'paid'; return;
  end if;

  insert into public.organization_addons (organization_id, addon_key, billing_period, starts_at, expires_at, last_invoice_id)
  values (v_inv.organization_id, v_inv.addon_key, v_inv.addon_period, v_start, v_end, v_inv.id)
  on conflict (organization_id, addon_key) do update
    set billing_period = excluded.billing_period, starts_at = excluded.starts_at,
        expires_at = excluded.expires_at, last_invoice_id = excluded.last_invoice_id, updated_at = now();

  v_event := case when v_cur.id is null then 'purchased' when v_was = 'expired' then 'restored' else 'renewed' end;
  perform public._log_addon_event(v_inv.organization_id, v_inv.addon_key, v_event, v_inv.id,
    p_details || jsonb_build_object('starts_at', v_start, 'expires_at', v_end, 'period', v_inv.addon_period));

  update public.payment_webhooks set processed = true, processed_at = now() where id = p_webhook_id;
  return query select false, v_inv.id, 'paid';
end;
$$;
revoke all on function public.apply_addon_payment(uuid,uuid,text,text,numeric,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.apply_addon_payment(uuid,uuid,text,text,numeric,text,text,jsonb) to service_role;

-- 8. Patch apply_webhook_payment in place: route add-on invoices to apply_addon_payment
do $m$
declare
  r record; v_def text; v_done int := 0;
  v_anchor constant text := 'if p_gateway::text = ''polar'' then';
  v_branch constant text := E'if v_inv.invoice_kind = ''addon'' then\n    return query select * from public.apply_addon_payment(v_webhook_id, v_inv.id, p_gateway::text, p_gateway_ref, p_amount, p_currency, p_event_type, v_details);\n    return;\n  end if;\n\n  ';
begin
  for r in select p.oid, pg_get_function_identity_arguments(p.oid) as args from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname = 'apply_webhook_payment' loop
    v_def := replace(pg_get_functiondef(r.oid), E'\r', '');
    if position('apply_addon_payment' in v_def) > 0 then v_done := v_done + 1; continue; end if;
    if array_length(string_to_array(v_def, v_anchor), 1) <> 2 then
      raise notice 'apply_webhook_payment(%) does not contain the expected line; skipped', r.args;
      continue;
    end if;
    execute replace(v_def, v_anchor, v_branch || v_anchor);
    v_done := v_done + 1;
  end loop;
  if v_done = 0 then raise exception 'apply_webhook_payment could not be patched; no changes made'; end if;
end
$m$;

-- 9. Patch the domain functions in place: billing roles may manage domains; custom domains need an add-on
do $m$
declare
  r record; v_def text;
  v_role constant text := 'get_my_role() is distinct from ''admin''';
  v_add_anchor constant text := 'if exists (select 1 from organization_domains where hostname = v_host) then';
  v_add_gate constant text := E'if p_domain_type = ''custom_domain'' and public._is_k12_org(v_org_id)\n     and not public._addon_effective(v_org_id, ''custom_domain'') then\n    raise exception ''A Custom Domain or White-Label add-on is required to add a custom domain'' using errcode = ''insufficient_privilege'';\n  end if;\n\n  ';
  v_act_anchor constant text := 'if v_row.ssl_status <> ''active'' then';
  v_act_gate constant text := E'if v_row.domain_type::text = ''custom_domain'' and public._is_k12_org(v_row.organization_id)\n     and not public._addon_effective(v_row.organization_id, ''custom_domain'') then\n    raise exception ''A Custom Domain or White-Label add-on is required to activate a custom domain'' using errcode = ''insufficient_privilege'';\n  end if;\n\n  ';
begin
  for r in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('add_organization_domain','activate_organization_domain','deactivate_organization_domain',
                             'delete_organization_domain','set_primary_organization_domain') loop
    v_def := replace(pg_get_functiondef(r.oid), E'\r', '');
    if position('can_manage_domains' in v_def) = 0 then
      if position(v_role in v_def) = 0 then
        raise notice '% has no admin-only check to replace; left unchanged', r.proname;
      else
        v_def := replace(v_def, v_role, 'not public.can_manage_domains()');
      end if;
    end if;
    if r.proname = 'add_organization_domain' and position('_addon_effective' in v_def) = 0 then
      if array_length(string_to_array(v_def, v_add_anchor), 1) <> 2 then raise exception 'add_organization_domain: expected line not found, stopping'; end if;
      v_def := replace(v_def, v_add_anchor, v_add_gate || v_add_anchor);
    end if;
    if r.proname = 'activate_organization_domain' and position('_addon_effective' in v_def) = 0 then
      if array_length(string_to_array(v_def, v_act_anchor), 1) <> 2 then raise exception 'activate_organization_domain: expected line not found, stopping'; end if;
      v_def := replace(v_def, v_act_anchor, v_act_gate || v_act_anchor);
    end if;
    execute v_def;
  end loop;
end
$m$;

-- 10. Portal resolver: a custom domain resolves only while entitled; school logo and colours show on the portal only with white-label
do $m$
declare
  r record; v_def text; v_done int := 0;
  v_logo constant text := 'o.logo_url, o.colors,';
  v_logo_new constant text := 'case when public._is_k12_org(o.id) and not public._addon_effective(o.id, ''white_label'') then null else o.logo_url end, case when public._is_k12_org(o.id) and not public._addon_effective(o.id, ''white_label'') then null else o.colors end,';
  v_where constant text := 'and d.activated_at is not null';
  v_where_new constant text := E'and d.activated_at is not null\n    and (d.domain_type::text <> ''custom_domain'' or not public._is_k12_org(o.id) or public._addon_effective(o.id, ''custom_domain''))';
begin
  for r in select p.oid, p.prosecdef from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname = 'resolve_organization_by_hostname' loop
    v_def := replace(pg_get_functiondef(r.oid), E'\r', '');
    if position('_addon_effective' in v_def) > 0 then v_done := v_done + 1; continue; end if;
    if array_length(string_to_array(v_def, v_logo), 1) <> 2 or array_length(string_to_array(v_def, v_where), 1) <> 2 then
      raise exception 'resolve_organization_by_hostname: expected lines not found, stopping';
    end if;
    execute replace(replace(v_def, v_logo, v_logo_new), v_where, v_where_new);
    v_done := v_done + 1;
    if not r.prosecdef then
      grant execute on function public._is_k12_org(uuid), public._addon_effective(uuid,text) to anon, authenticated;
      raise notice 'resolve_organization_by_hostname is not SECURITY DEFINER; the two helper checks were made callable by visitors';
    end if;
  end loop;
  if v_done = 0 then raise exception 'resolve_organization_by_hostname not found'; end if;
end
$m$;

commit;
