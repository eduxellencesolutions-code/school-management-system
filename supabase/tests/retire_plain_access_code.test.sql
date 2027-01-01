-- Applies the migration inside a transaction, checks the result, and rolls everything back. Safe to run before release.
begin;

do $a$
declare v_auth uuid;
begin
  select id into v_auth from auth.users limit 1;
  insert into public.parent_accounts (id, full_name, email, phone, auth_user_id, access_code_active, access_code)
    values ('00000000-0000-0000-0000-00000000aaaa', 'Legacy Parent', 'legacy.parent@example.com', '08038880001', v_auth, true, 'LEGACY1');
end
$a$;

-- Retire the plain-text parent access code. Run this AFTER the new sign-in (hashed codes) is deployed: the old sign-in reads this column.
-- 1. Any parent who still only has a plain-text code gets a hashed code (valid 180 days) so they can still sign in.
-- 2. The plain-text column is cleared.
-- 3. A trigger keeps it empty, so no code path can store a readable code again.
insert into public.parent_access_codes (parent_id, organization_id, code_hash, purpose, expires_at)
select pa.id,
       (select l.organization_id from public.parent_learner_links pll join public.learners l on l.id = pll.learner_id where pll.parent_id = pa.id limit 1),
       extensions.crypt(upper(btrim(pa.access_code)), extensions.gen_salt('bf', 8)), 'legacy', now() + interval '180 days'
  from public.parent_accounts pa
 where pa.access_code is not null and btrim(pa.access_code) <> ''
   and not exists (select 1 from public.parent_access_codes x where x.parent_id = pa.id and x.revoked_at is null);

update public.parent_accounts set access_code = null where access_code is not null;

create or replace function public.parent_accounts_no_plain_code() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.access_code := null;
  return new;
end $$;

drop trigger if exists parent_accounts_no_plain_code on public.parent_accounts;
create trigger parent_accounts_no_plain_code before insert or update of access_code on public.parent_accounts
  for each row execute function public.parent_accounts_no_plain_code();

do $b$
declare v_p uuid := '00000000-0000-0000-0000-00000000aaaa'; v_new uuid; j jsonb;
begin
  assert (select count(*) from public.parent_accounts where access_code is not null) = 0, 'no plain-text codes remain';
  assert exists (select 1 from public.parent_access_codes where parent_id = v_p and revoked_at is null and purpose = 'legacy'), 'the legacy code was hashed first';
  delete from public.parent_auth_attempts;
  j := public.parent_verify_login('08038880001', 'LEGACY1', null);
  assert (j->>'ok')::boolean, 'the parent can still sign in with the code they already had: ' || j::text;

  insert into public.parent_accounts (full_name, email, phone, access_code) values ('New Parent', 'new.parent@example.com', '08038880002', 'PLAIN123') returning id into v_new;
  assert (select access_code from public.parent_accounts where id = v_new) is null, 'a plain-text code cannot be stored on insert';
  update public.parent_accounts set access_code = 'PLAIN456' where id = v_new;
  assert (select access_code from public.parent_accounts where id = v_new) is null, 'a plain-text code cannot be stored on update';
  update public.parent_accounts set full_name = 'Renamed' where id = v_new;
  assert (select full_name from public.parent_accounts where id = v_new) = 'Renamed', 'ordinary updates still work';
end
$b$;

select 'PLAIN-TEXT CODE RETIREMENT TESTS PASSED' as result;
rollback;
