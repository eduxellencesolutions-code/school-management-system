-- Add-on rules: purchase, independence, grace, late renewal, restoration, isolation, audit. Rolls back.
begin;

create function pg_temp.pay(p_org uuid, p_addon text, p_period text, p_amount numeric,
                            p_covers_until timestamptz default null, p_replay boolean default false) returns text
language plpgsql as $f$
declare v_ref text := 'ADDONTEST-' || gen_random_uuid(); v_event text := gen_random_uuid()::text; r record;
begin
  insert into public.subscription_invoices
    (organization_id, total_usd, fx_rate, fx_locked_at, local_currency, local_amount, billing_status, validity_until,
     gateway_metadata, invoice_number, gateway, gateway_reference, invoice_kind, addon_key, addon_period, covers_until)
  values (p_org, 25, 1600, now(), 'NGN', 40000, 'pending_payment', now() + interval '1 day',
          '{}'::jsonb, v_ref, 'paystack', v_ref, 'addon', p_addon, p_period, p_covers_until);
  select * into r from public.apply_webhook_payment(p_gateway => 'paystack', p_event_id => v_event,
    p_event_type => 'charge.success', p_gateway_ref => v_ref, p_amount => p_amount, p_currency => 'NGN', p_payload => '{}'::jsonb);
  if p_replay then
    select * into r from public.apply_webhook_payment(p_gateway => 'paystack', p_event_id => v_event,
      p_event_type => 'charge.success', p_gateway_ref => v_ref, p_amount => p_amount, p_currency => 'NGN', p_payload => '{}'::jsonb);
  end if;
  return r::text;
end $f$;

do $t$
declare
  a uuid; b uuid; res text; v_old timestamptz; v_new timestamptz; v_start timestamptz; n int;
  v_logo constant text := 'https://example.invalid/logo.png';
  v_colors constant jsonb := '{"primary":"#112233","secondary":"#445566"}'::jsonb;
  v_logo_after text; v_colors_after jsonb;
begin
  assert (select price_usd from public.addon_catalog where addon_key = 'custom_domain' and billing_period = 'annual') = 25, 'C1: custom domain is $25 a year';
  assert (select price_usd from public.addon_catalog where addon_key = 'white_label' and billing_period = 'annual') = 75, 'C2: white-label is $75 a year';
  assert (select price_usd from public.addon_catalog where addon_key = 'white_label' and billing_period = 'term') = 30, 'C3: white-label is $30 a term';

  assert (select min(grace_days) from public.addon_catalog) = 30 and (select max(grace_days) from public.addon_catalog) = 30, 'C4: every add-on has 30 days of grace';

  insert into public.organizations (name, type, subscription_plan, subscription_status, created_at, updated_at)
    values ('__ADDON_TEST_A__', 'school', 'free', 'active', now(), now()) returning id into a;
  insert into public.organizations (name, type, subscription_plan, subscription_status, created_at, updated_at)
    values ('__ADDON_TEST_B__', 'school', 'free', 'active', now(), now()) returning id into b;
  update public.organizations set logo_url = v_logo, colors = v_colors where id = a;

  -- A1 custom domain purchase
  res := pg_temp.pay(a, 'custom_domain', 'annual', 40000);
  assert res like '%,paid)', 'A1: payment should succeed, got ' || res;
  select expires_at into v_new from public.organization_addons where organization_id = a and addon_key = 'custom_domain';
  assert v_new between now() + interval '11 months 29 days' and now() + interval '12 months 1 day', 'A1: runs about 12 months';
  assert public._addon_status_at(a, 'custom_domain', now()) = 'active', 'A1: custom domain active';
  assert not public._addon_effective(a, 'white_label'), 'A1: a custom domain does not give white-label';

  -- A2 white-label purchase
  res := pg_temp.pay(a, 'white_label', 'annual', 40000);
  assert res like '%,paid)', 'A2: white-label payment should succeed';
  assert public._addon_effective(a, 'white_label'), 'A2: white-label active';

  -- A3 independence and inclusion
  update public.organization_addons set expires_at = now() - interval '40 days' where organization_id = a and addon_key = 'white_label';
  assert public._addon_effective(a, 'custom_domain'), 'A3: a separately paid custom domain survives white-label expiry';
  assert not public._addon_effective(a, 'white_label'), 'A3: white-label is off after its grace';
  update public.organization_addons set expires_at = now() - interval '40 days' where organization_id = a and addon_key = 'custom_domain';
  assert not public._addon_effective(a, 'custom_domain'), 'A3: both expired means no custom domain';
  update public.organization_addons set expires_at = now() + interval '30 days' where organization_id = a and addon_key = 'white_label';
  assert public._addon_effective(a, 'custom_domain'), 'A3: active white-label includes custom domain';
  assert public._addon_status_at(a, 'custom_domain', now()) = 'expired', 'A3: its own record is still expired';

  -- A4 grace period
  update public.organization_addons set expires_at = now() - interval '10 days' where organization_id = a and addon_key = 'white_label';
  assert public._addon_status_at(a, 'white_label', now()) = 'grace' and public._addon_effective(a, 'white_label'), 'A4: 10 days after expiry is still grace';
  update public.organization_addons set expires_at = now() - interval '31 days' where organization_id = a and addon_key = 'white_label';
  assert public._addon_status_at(a, 'white_label', now()) = 'expired' and not public._addon_effective(a, 'white_label'), 'A4: 31 days after expiry is off';

  -- A5 renewing during grace continues from the old expiry
  update public.organization_addons set expires_at = now() - interval '10 days' where organization_id = a and addon_key = 'white_label';
  select expires_at into v_old from public.organization_addons where organization_id = a and addon_key = 'white_label';
  res := pg_temp.pay(a, 'white_label', 'annual', 40000);
  select expires_at into v_new from public.organization_addons where organization_id = a and addon_key = 'white_label';
  assert abs(extract(epoch from (v_new - (v_old + interval '12 months')))) < 5, 'A5: continues from the old expiry';

  -- A6 late renewal restores, and branding is untouched
  update public.organization_addons set expires_at = now() - interval '60 days' where organization_id = a and addon_key = 'white_label';
  res := pg_temp.pay(a, 'white_label', 'annual', 40000);
  select starts_at, expires_at into v_start, v_new from public.organization_addons where organization_id = a and addon_key = 'white_label';
  assert abs(extract(epoch from (v_start - now()))) < 60, 'A6: a new period starts at payment';
  assert abs(extract(epoch from (v_new - (now() + interval '12 months')))) < 60, 'A6: 12 months from payment';
  assert public._addon_effective(a, 'white_label'), 'A6: restored';
  select logo_url, colors into v_logo_after, v_colors_after from public.organizations where id = a;
  assert v_logo_after = v_logo and v_colors_after = v_colors, 'A6: logo and colours are never changed by expiry or restoration';

  -- A7 per-term white-label ends with its term
  res := pg_temp.pay(b, 'white_label', 'term', 40000, now() + interval '90 days');
  select expires_at into v_new from public.organization_addons where organization_id = b and addon_key = 'white_label';
  assert abs(extract(epoch from (v_new - (now() + interval '90 days')))) < 5, 'A7: term add-on expires at the end of its term';

  -- A8 underpayment grants nothing
  res := pg_temp.pay(b, 'custom_domain', 'annual', 1000);
  assert res like '%,amount_too_low)', 'A8: underpayment refused, got ' || res;
  assert not exists (select 1 from public.organization_addons where organization_id = b and addon_key = 'custom_domain'), 'A8: nothing granted';

  -- A9 tenant isolation
  assert public._addon_status_at(b, 'custom_domain', now()) = 'none', 'A9: school B has no custom domain of its own';
  select count(*) into n from public.organization_addons where organization_id = a;
  assert n = 2, 'A9: school A rows are unaffected by school B';

  -- A10 a repeated webhook does not extend twice
  res := pg_temp.pay(b, 'custom_domain', 'annual', 40000, null, true);
  assert res like '(t,%', 'A10: the repeat is reported as already processed, got ' || res;
  select expires_at into v_new from public.organization_addons where organization_id = b and addon_key = 'custom_domain';
  assert v_new < now() + interval '12 months 1 day', 'A10: not extended twice';

  -- A11 audit trail
  assert exists (select 1 from public.addon_events where organization_id = a and event_type = 'purchased'), 'A11: purchase logged';
  assert exists (select 1 from public.addon_events where organization_id = a and event_type = 'renewed'), 'A11: renewal logged';
  assert exists (select 1 from public.addon_events where organization_id = a and event_type = 'restored'), 'A11: restoration logged';
  begin
    update public.addon_events set details = '{}'::jsonb where organization_id = a;
    assert false, 'AUDIT_NOT_PROTECTED';
  exception when others then
    if sqlerrm like '%append-only%' then null; else raise; end if;
  end;
  -- A12 the portal resolver follows entitlements, and never touches stored branding
  insert into public.organization_domains (organization_id, hostname, domain_type, verification_status, verified_at, ssl_status, activated_at)
    values (a, 'portal.addon-test-a.example.com', 'custom_domain', 'verified', now(), 'active', now());
  update public.organization_addons set expires_at = now() + interval '30 days' where organization_id = a and addon_key = 'white_label';
  assert (select count(*) from public.resolve_organization_by_hostname('portal.addon-test-a.example.com')) = 1, 'A12: resolves while entitled';
  assert (select to_jsonb(t)::text from public.resolve_organization_by_hostname('portal.addon-test-a.example.com') t) like '%example.invalid/logo.png%', 'A12: logo shown with white-label';
  update public.organization_addons set expires_at = now() - interval '40 days' where organization_id = a and addon_key = 'white_label';
  update public.organization_addons set expires_at = now() - interval '40 days' where organization_id = a and addon_key = 'custom_domain';
  assert (select count(*) from public.resolve_organization_by_hostname('portal.addon-test-a.example.com')) = 0, 'A12: stops resolving after both expire';
  update public.organization_addons set expires_at = now() + interval '30 days' where organization_id = a and addon_key = 'custom_domain';
  assert (select count(*) from public.resolve_organization_by_hostname('portal.addon-test-a.example.com')) = 1, 'A12: a separately paid custom domain resolves without white-label';
  assert (select to_jsonb(t)::text from public.resolve_organization_by_hostname('portal.addon-test-a.example.com') t) not like '%example.invalid/logo.png%', 'A12: no logo without white-label';
  select logo_url, colors into v_logo_after, v_colors_after from public.organizations where id = a;
  assert v_logo_after = v_logo and v_colors_after = v_colors, 'A12: stored branding is never changed';
  assert exists (select 1 from public.organization_domains where hostname = 'portal.addon-test-a.example.com'), 'A12: the domain row is never removed';
end
$t$;

select 'ALL ADD-ON TESTS PASSED' as result;
rollback;
