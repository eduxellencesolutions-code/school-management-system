-- Nigerian message prices: estimated provider cost + N5 profit (about USD 0.0037 at N1,350/USD).
-- Fallback rows for other countries are switched off until their real costs are known.
begin;

update public.message_pricing set base_cost_usd = 0.0059, service_fee_usd = 0.0037, updated_at = now()
 where channel = 'sms' and country_code = 'NG';
update public.message_pricing set base_cost_usd = 0.0067, service_fee_usd = 0.0037, updated_at = now()
 where channel = 'whatsapp' and country_code = 'NG' and segment_type = 'utility';
update public.message_pricing set base_cost_usd = 0.0516, service_fee_usd = 0.0037, updated_at = now()
 where channel = 'whatsapp' and country_code = 'NG' and segment_type = 'marketing';
update public.message_pricing set is_active = false, updated_at = now() where country_code = '*';

insert into public.message_rate_history
  (channel, country_code, provider_key, segment_type, base_cost_usd, service_fee_usd, tax_pct, effective_from, change_reason)
select channel, country_code, provider, segment_type, base_cost_usd, service_fee_usd, tax_pct, now(),
       'Cost estimated from market data; N5 target profit at about N1,350 per USD'
from public.message_pricing where country_code = 'NG';

commit;
