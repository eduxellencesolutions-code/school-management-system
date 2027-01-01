-- Removes the guard trigger only. Cleared plain-text codes cannot be restored; parents keep signing in with their hashed codes.
begin;
drop trigger if exists parent_accounts_no_plain_code on public.parent_accounts;
drop function if exists public.parent_accounts_no_plain_code();
commit;
