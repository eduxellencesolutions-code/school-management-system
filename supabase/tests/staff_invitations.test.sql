do $$
begin
  if to_regclass('public.staff_invitations') is null then
    raise exception 'FAIL: staff_invitations table is missing';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.staff_invitations'::regclass) then
    raise exception 'FAIL: row level security is not enabled';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'staff_invitations') then
    raise exception 'FAIL: unexpected policies exist, the table must be server-only';
  end if;
  if has_table_privilege('anon', 'public.staff_invitations', 'select')
     or has_table_privilege('authenticated', 'public.staff_invitations', 'select')
     or has_table_privilege('authenticated', 'public.staff_invitations', 'insert')
     or has_table_privilege('authenticated', 'public.staff_invitations', 'update') then
    raise exception 'FAIL: anon or authenticated can access staff_invitations';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='staff_invitations_code_hash_key') then
    raise exception 'FAIL: unique code_hash index missing';
  end if;
  if not exists (select 1 from pg_indexes where schemaname='public' and indexname='staff_invitations_pending_staff_number_key') then
    raise exception 'FAIL: pending staff number index missing';
  end if;
  raise notice 'PASS: staff_invitations is server-only with unique hashed codes';
end $$;
