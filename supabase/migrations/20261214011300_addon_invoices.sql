-- Creates a locked add-on invoice: USD reference price from the catalog, exchange rate and rounding exactly as for subscriptions.
begin;

create or replace function public.create_addon_invoice(p_org uuid, p_addon text, p_period text, p_created_by uuid)
returns table (r_invoice_id uuid, r_invoice_number text, r_total_usd numeric, r_local_amount numeric,
               r_local_currency text, r_validity_until timestamptz, r_covers_until timestamptz)
language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare
  v_type text; v_current_term uuid;
  v_cat public.addon_catalog; v_cur public.organization_addons;
  v_currency text; v_rate numeric; v_adj numeric := 0; v_local numeric;
  v_term_id uuid; v_session_id uuid; v_end date; v_status text; v_covers timestamptz;
  v_ttl integer; v_validity timestamptz; v_no text; v_id uuid;
  v_window constant interval := interval '60 days';
begin
  select o.type::text, o.current_term_id into v_type, v_current_term from public.organizations o where o.id = p_org;
  if v_type is distinct from 'school' then
    raise exception 'Add-ons are only available to school accounts';
  end if;

  select * into v_cat from public.addon_catalog c
   where c.addon_key = p_addon and c.billing_period = p_period and c.is_active;
  if v_cat.addon_key is null then
    raise exception 'This add-on option is not available';
  end if;

  if p_addon = 'custom_domain' and public._addon_status_at(p_org, 'white_label', now()) in ('active','grace') then
    raise exception 'A custom domain is included while your White-Label add-on is active';
  end if;

  select * into v_cur from public.organization_addons a where a.organization_id = p_org and a.addon_key = p_addon;
  if p_period = 'annual' and v_cur.id is not null and v_cur.expires_at > now() + v_window then
    raise exception 'Renewal opens 60 days before your current add-on expires';
  end if;

  select bp.billing_currency into v_currency from public.school_billing_profile bp where bp.organization_id = p_org;
  if v_currency is null then
    raise exception 'No billing profile for this school';
  end if;

  if v_currency is distinct from 'USD' then
    select fx.rate into v_rate from public.get_latest_fx_rate('USD', v_currency, 120) fx limit 1;
    if v_rate is null then
      raise exception 'Cannot create invoice: FX rate unavailable for currency %', v_currency;
    end if;
    select (pc.value #>> '{}')::numeric into v_adj from public.pricing_config pc where pc.key = 'fx_adjustment_pct';
    v_adj := coalesce(v_adj, 0);
    v_local := round(v_cat.price_usd * v_rate * (1 + v_adj), 2);
  else
    v_rate := 1;
    v_local := v_cat.price_usd;
  end if;

  if p_period = 'term' then
    select t.id, t.session_id, t.end_date, t.status::text into v_term_id, v_session_id, v_end, v_status
      from public.terms t where t.id = v_current_term and t.organization_id = p_org;
    if v_term_id is null then
      raise exception 'Set your current term under Settings > Academic Periods before paying';
    end if;
    if v_status in ('closed','archived') then
      raise exception 'Your current term is closed. Open the new term before paying';
    end if;
    if v_end is null then
      raise exception 'Set the term start and end dates before paying';
    end if;
    v_covers := (v_end + 1)::timestamptz;
    if v_covers <= now() then
      raise exception 'The current term has ended. Update your academic calendar';
    end if;
    if v_cur.id is not null and v_covers <= v_cur.expires_at then
      raise exception 'Your add-on already covers this term';
    end if;
  end if;

  select (pc.value #>> '{}')::integer into v_ttl from public.pricing_config pc where pc.key = 'invoice_ttl_hours';
  v_ttl := coalesce(v_ttl, 24);
  v_validity := now() + (v_ttl || ' hours')::interval;
  v_no := 'ADD-' || to_char(now(), 'YYYY') || '-' || upper(substring(gen_random_uuid()::text from 1 for 8));

  insert into public.subscription_invoices (
    organization_id, snapshot_id, total_usd, fx_rate, fx_locked_at, local_currency, local_amount,
    billing_status, validity_until, invoice_number, created_by, covers_from, covers_until,
    covered_term_id, covered_session_id, invoice_kind, addon_key, addon_period
  ) values (
    p_org, null, v_cat.price_usd, v_rate, now(), v_currency, v_local,
    'quoted', v_validity, v_no, p_created_by, now(), v_covers,
    v_term_id, v_session_id, 'addon', p_addon, p_period
  ) returning id into v_id;

  return query select v_id, v_no, v_cat.price_usd, v_local, v_currency, v_validity, v_covers;
end;
$$;

revoke all on function public.create_addon_invoice(uuid,text,text,uuid) from public, anon, authenticated;
grant execute on function public.create_addon_invoice(uuid,text,text,uuid) to service_role;

commit;
