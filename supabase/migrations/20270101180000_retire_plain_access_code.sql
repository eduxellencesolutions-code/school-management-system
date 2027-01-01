begin;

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

commit;
