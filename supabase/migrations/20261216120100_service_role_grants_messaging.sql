-- The automatic-message sender reads these two tables with the service role; without SELECT, absence and fee messages could never be built.
begin;

grant select on table public.attendance_records to service_role;
grant select on table public.fee_records to service_role;

do $$
begin
  assert has_table_privilege('service_role', 'public.attendance_records', 'select'), 'service_role cannot read attendance_records';
  assert has_table_privilege('service_role', 'public.fee_records', 'select'), 'service_role cannot read fee_records';
end $$;

commit;
