begin;
grant select on public.message_pricing to authenticated;
grant select on public.message_rate_history to authenticated;
drop function if exists public.get_message_prices(text);
commit;
