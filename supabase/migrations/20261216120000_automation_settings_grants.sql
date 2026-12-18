-- The settings table was created without table privileges, so saving (user) and the scheduled sender (service role) were refused.
begin;

grant select, insert, update on table public.message_automation_settings to authenticated;
grant select, insert, update, delete on table public.message_automation_settings to service_role;

do $$
begin
  assert has_table_privilege('authenticated', 'public.message_automation_settings', 'insert'), 'authenticated cannot insert';
  assert has_table_privilege('service_role', 'public.message_automation_settings', 'select'), 'service_role cannot select';
  assert not has_table_privilege('anon', 'public.message_automation_settings', 'select'), 'anon must not read';
end $$;

commit;
