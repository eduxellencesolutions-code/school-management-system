-- Schools see only the final price per message. Provider cost and our margin stay server-side.
-- Apply BEFORE deploying the updated wallet page (the page reads prices through this function).
begin;

create or replace function public.get_message_prices(p_country text default 'NG')
returns table (channel text, segment_type text, price_usd numeric)
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select p.channel::text, p.segment_type::text,
         round((p.base_cost_usd + p.service_fee_usd) * (1 + p.tax_pct / 100), 6)
  from public.message_pricing p
  where p.country_code = p_country and p.is_active
$$;

revoke all on function public.get_message_prices(text) from public, anon;
grant execute on function public.get_message_prices(text) to authenticated, service_role;

revoke select on public.message_pricing from anon, authenticated;
revoke select on public.message_rate_history from anon, authenticated;

commit;
