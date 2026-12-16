-- Server routes (parent portal, announcements, domain verification, signup-notification outbox, referrals, resources, analytics)
-- use the service role on these tables, but the role had no table privileges. The service key is server-only and RLS still protects browser users.
begin;

grant select, insert, update, delete on table public.academic_reviewer_scopes, public.announcements, public.homework_submissions, public.organization_domains, public.parent_accounts, public.parent_learner_links, public.referral_attempts, public.representative_resources, public.signup_notification_outbox to service_role;

do $$
begin
  assert has_table_privilege('service_role', 'public.academic_reviewer_scopes', 'select'), 'service_role cannot read academic_reviewer_scopes';
  assert has_table_privilege('service_role', 'public.announcements', 'select'), 'service_role cannot read announcements';
  assert has_table_privilege('service_role', 'public.homework_submissions', 'select'), 'service_role cannot read homework_submissions';
  assert has_table_privilege('service_role', 'public.organization_domains', 'select'), 'service_role cannot read organization_domains';
  assert has_table_privilege('service_role', 'public.parent_accounts', 'select'), 'service_role cannot read parent_accounts';
  assert has_table_privilege('service_role', 'public.parent_learner_links', 'select'), 'service_role cannot read parent_learner_links';
  assert has_table_privilege('service_role', 'public.referral_attempts', 'select'), 'service_role cannot read referral_attempts';
  assert has_table_privilege('service_role', 'public.representative_resources', 'select'), 'service_role cannot read representative_resources';
  assert has_table_privilege('service_role', 'public.signup_notification_outbox', 'select'), 'service_role cannot read signup_notification_outbox';
end $$;

commit;
