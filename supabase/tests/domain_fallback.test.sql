-- Expired custom domains fall back to the Eduxellence address; nothing else changes. Rolls back.
begin;

do $t$
declare a uuid; u uuid; fb text;
begin
  insert into public.organizations (name, type, subscription_plan, subscription_status, created_at, updated_at)
    values ('__FALLBACK_TEST_SCHOOL__', 'school', 'free', 'active', now(), now()) returning id into a;
  insert into public.organizations (name, type, subscription_plan, subscription_status, created_at, updated_at)
    values ('__FALLBACK_TEST_UNI__', 'university', 'free', 'active', now(), now()) returning id into u;

  insert into public.organization_domains (organization_id, hostname, domain_type, verification_status, verified_at, ssl_status, activated_at, is_primary)
    values (a, 'fbtest.eduxellence.org', 'eduxellence_subdomain', 'verified', now(), 'active', now(), false),
           (a, 'portal.fb-test.example.com', 'custom_domain', 'verified', now(), 'active', now(), false),
           (u, 'portal.fb-uni.example.com', 'custom_domain', 'verified', now(), 'active', now(), false);

  assert public.get_custom_domain_fallback('portal.fb-test.example.com') = 'fbtest.eduxellence.org',
    'F1: without an add-on the custom domain falls back to the Eduxellence address';

  insert into public.organization_addons (organization_id, addon_key, billing_period, starts_at, expires_at)
    values (a, 'custom_domain', 'annual', now() - interval '300 days', now() + interval '65 days');
  assert public.get_custom_domain_fallback('portal.fb-test.example.com') is null, 'F2: no redirect while the add-on is active';

  update public.organization_addons set expires_at = now() - interval '10 days' where organization_id = a;
  assert public.get_custom_domain_fallback('portal.fb-test.example.com') is null, 'F3: still no redirect during grace';

  update public.organization_addons set expires_at = now() - interval '31 days' where organization_id = a;
  assert public.get_custom_domain_fallback('portal.fb-test.example.com') = 'fbtest.eduxellence.org', 'F4: redirect after grace ends';

  update public.organization_addons set expires_at = now() + interval '300 days' where organization_id = a;
  assert public.get_custom_domain_fallback('portal.fb-test.example.com') is null, 'F5: renewing restores the custom domain';

  assert public.get_custom_domain_fallback('portal.fb-uni.example.com') is null, 'F6: universities are never redirected';
  assert public.get_custom_domain_fallback('unknown.example.org') is null, 'F7: unknown hosts reveal nothing';
  assert public.get_custom_domain_fallback('fbtest.eduxellence.org') is null, 'F8: Eduxellence addresses are never redirected';
  assert exists (select 1 from public.organization_domains where hostname = 'portal.fb-test.example.com' and activated_at is not null),
    'F9: the custom domain record is untouched';
end
$t$;

select 'ALL DOMAIN FALLBACK TESTS PASSED' as result;
rollback;
