-- Money-moving functions must only be callable by the server (service role).
begin;

revoke execute on function public.apply_webhook_payment(payment_provider, text, text, text, numeric, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.apply_webhook_payment(payment_provider, text, text, text, numeric, text, jsonb)
  to service_role;

revoke execute on function public.debit_wallet_for_message(uuid, wallet_channel, numeric, text, uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.debit_wallet_for_message(uuid, wallet_channel, numeric, text, uuid, text, uuid)
  to service_role;

commit;
