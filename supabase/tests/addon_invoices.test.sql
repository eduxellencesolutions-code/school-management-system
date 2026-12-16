-- Add-on invoices: price, exchange rate and rounding match subscriptions; rules enforced; end-to-end payment. Rolls back.
begin;

do $t$
declare
  a uuid; r record; v_rate numeric; v_adj numeric := 0; v_expect numeric; res record; v_exp timestamptz;
begin
  insert into public.organizations (name, type, subscription_plan, subscription_status, created_at, updated_at)
    values ('__ADDON_INV_TEST__', 'school', 'free', 'active', now(), now()) returning id into a;
  insert into public.school_billing_profile (organization_id, billing_country, billing_currency, market_tier)
    select a, 'NG', 'NGN', 'standard_african'
     where not exists (select 1 from public.school_billing_profile where organization_id = a);
  update public.school_billing_profile set billing_country = 'NG', billing_currency = 'NGN' where organization_id = a;

  select fx.rate into v_rate from public.get_latest_fx_rate('USD', 'NGN', 120) fx limit 1;
  assert v_rate is not null, 'B0: a USD to NGN rate must exist';
  select (pc.value #>> '{}')::numeric into v_adj from public.pricing_config pc where pc.key = 'fx_adjustment_pct';
  v_adj := coalesce(v_adj, 0);

  select * into r from public.create_addon_invoice(a, 'custom_domain', 'annual', null);
  assert r.r_total_usd = 25, 'B1: custom domain is $25';
  v_expect := round(25 * v_rate * (1 + v_adj), 2);
  assert r.r_local_amount = v_expect and r.r_local_currency = 'NGN', 'B1: same rate and rounding as subscriptions';
  assert exists (select 1 from public.subscription_invoices
                  where id = r.r_invoice_id and invoice_kind = 'addon' and snapshot_id is null and access_until is null
                    and billing_status::text = 'quoted' and invoice_number like 'ADD-%'),
    'B1: stored as an unpaid add-on invoice that never grants result access';

  select * into r from public.create_addon_invoice(a, 'white_label', 'annual', null);
  assert r.r_total_usd = 75, 'B2: white-label is $75 a year';

  begin
    perform public.create_addon_invoice(a, 'white_label', 'term', null);
    assert false, 'B3_NOT_REFUSED';
  exception when others then
    if sqlerrm like '%current term%' then null; else raise; end if;
  end;

  insert into public.organization_addons (organization_id, addon_key, billing_period, starts_at, expires_at)
    values (a, 'white_label', 'annual', now(), now() + interval '30 days');
  begin
    perform public.create_addon_invoice(a, 'custom_domain', 'annual', null);
    assert false, 'B4_NOT_REFUSED';
  exception when others then
    if sqlerrm like '%included%' then null; else raise; end if;
  end;
  delete from public.organization_addons where organization_id = a and addon_key = 'white_label';

  insert into public.organization_addons (organization_id, addon_key, billing_period, starts_at, expires_at)
    values (a, 'custom_domain', 'annual', now() - interval '165 days', now() + interval '200 days');
  begin
    perform public.create_addon_invoice(a, 'custom_domain', 'annual', null);
    assert false, 'B5_NOT_REFUSED';
  exception when others then
    if sqlerrm like '%Renewal opens%' then null; else raise; end if;
  end;

  update public.organization_addons set expires_at = now() + interval '30 days' where organization_id = a and addon_key = 'custom_domain';
  select expires_at into v_exp from public.organization_addons where organization_id = a and addon_key = 'custom_domain';
  select * into r from public.create_addon_invoice(a, 'custom_domain', 'annual', null);
  update public.subscription_invoices set gateway = 'paystack', gateway_reference = invoice_number where id = r.r_invoice_id;

  select * into res from public.apply_webhook_payment(p_gateway => 'paystack', p_event_id => gen_random_uuid()::text,
    p_event_type => 'charge.success', p_gateway_ref => r.r_invoice_number, p_amount => r.r_local_amount,
    p_currency => 'NGN', p_payload => '{}'::jsonb);
  assert res::text like '%,paid)', 'B6: payment succeeds, got ' || res::text;
  assert (select expires_at from public.organization_addons where organization_id = a and addon_key = 'custom_domain')
         between v_exp + interval '12 months' - interval '5 seconds' and v_exp + interval '12 months' + interval '5 seconds',
    'B6: renewal continues from the old expiry by one year';

  begin
    update public.subscription_invoices set total_usd = 1 where id = r.r_invoice_id;
    assert false, 'B7_NOT_PROTECTED';
  exception when others then
    if sqlerrm like '%immutable%' then null; else raise; end if;
  end;
end
$t$;

select 'ALL ADD-ON INVOICE TESTS PASSED' as result;
rollback;
