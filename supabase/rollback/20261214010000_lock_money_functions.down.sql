-- WARNING: this re-opens the functions to every signed-in user. Use only to diagnose a broken payment flow.
begin;
grant execute on function public.apply_webhook_payment(payment_provider, text, text, text, numeric, text, jsonb) to authenticated;
grant execute on function public.debit_wallet_for_message(uuid, wallet_channel, numeric, text, uuid, text, uuid) to authenticated;
commit;
