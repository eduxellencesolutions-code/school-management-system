-- Domain health: alert rules and monitoring list; admin views refuse non-super-admins. Rolls back.
begin;

do $t$
declare a uuid; d uuid; r jsonb; n int;
begin
  insert into public.organizations (name, type, subscription_plan, subscription_status, created_at, updated_at)
    values ('__HEALTH_TEST_SCHOOL__', 'school', 'free', 'active', now(), now()) returning id into a;
  insert into public.organization_domains (organization_id, hostname, domain_type, verification_status, verified_at, ssl_status, activated_at)
    values (a, 'portal.health-test.example.com', 'custom_domain', 'verified', now(), 'active', now()) returning id into d;

  -- not monitored without an add-on, monitored with one
  select count(*) into n from public.list_domains_to_monitor() where r_domain_id = d;
  assert n = 0, 'H1: a lapsed custom domain is not monitored';
  insert into public.organization_addons (organization_id, addon_key, billing_period, starts_at, expires_at)
    values (a, 'custom_domain', 'annual', now() - interval '10 days', now() + interval '355 days');
  select count(*) into n from public.list_domains_to_monitor() where r_domain_id = d;
  assert n = 1, 'H1: a covered custom domain is monitored';

  r := public.record_domain_health(d, true, '1.2.3.4', true, now() + interval '60 days', null, 200);
  assert r->>'status' = 'healthy' and r->>'alert_kind' is null, 'H2: healthy, no alert';

  r := public.record_domain_health(d, false, 'ENOTFOUND', true, null, null, null);
  assert r->>'status' = 'failing' and r->>'alert_kind' is null, 'H3: one failure does not alert';
  r := public.record_domain_health(d, false, 'ENOTFOUND', true, null, null, null);
  assert r->>'alert_kind' = 'failing', 'H3: the second failure alerts';
  r := public.record_domain_health(d, false, 'ENOTFOUND', true, null, null, null);
  assert r->>'alert_kind' is null, 'H3: no repeat alert while still failing';

  r := public.record_domain_health(d, true, '1.2.3.4', true, now() + interval '60 days', null, 200);
  assert r->>'alert_kind' = 'recovered', 'H4: recovery is announced once';
  r := public.record_domain_health(d, true, '1.2.3.4', true, now() + interval '60 days', null, 200);
  assert r->>'alert_kind' is null, 'H4: and not repeated';

  r := public.record_domain_health(d, true, '1.2.3.4', true, now() + interval '10 days', null, 200);
  assert r->>'status' = 'warning' and r->>'alert_kind' = 'warning', 'H5: a certificate expiring within 14 days warns';
  r := public.record_domain_health(d, true, '1.2.3.4', true, now() + interval '9 days', null, 200);
  assert r->>'alert_kind' is null, 'H5: the warning is not repeated every check';

  r := public.record_domain_health(d, true, '1.2.3.4', false, null, 'CERT_HAS_EXPIRED', null);
  assert r->>'status' = 'failing' and (r->>'message') like '%Certificate problem%', 'H6: a bad certificate fails';
  r := public.record_domain_health(d, true, '1.2.3.4', true, now() + interval '60 days', null, 404);
  assert r->>'status' = 'failing', 'H6: a 404 from the host means it is not connected, so it fails';

  begin
    perform * from public.admin_addons_overview();
    assert false, 'H7_NOT_REFUSED';
  exception when others then
    if sqlerrm like '%Not authorized%' then null; else raise; end if;
  end;
  begin
    perform public.admin_addons_summary();
    assert false, 'H7_NOT_REFUSED';
  exception when others then
    if sqlerrm like '%Not authorized%' then null; else raise; end if;
  end;
  begin
    perform * from public.admin_domain_health();
    assert false, 'H7_NOT_REFUSED';
  exception when others then
    if sqlerrm like '%Not authorized%' then null; else raise; end if;
  end;
end
$t$;

select 'ALL DOMAIN HEALTH TESTS PASSED' as result;
rollback;
