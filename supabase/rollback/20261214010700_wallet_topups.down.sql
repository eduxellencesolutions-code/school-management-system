-- Do not run once real top-ups exist: this drops the payment records.
begin;
drop function if exists public.confirm_wallet_topup(text, text, text, numeric, text);
drop function if exists public.create_wallet_topup(uuid, uuid, numeric, text);
drop table if exists public.wallet_topups;
commit;
