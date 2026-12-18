-- Termii's Nigerian rate is NGN 5.90 per SMS. Price = that cost + N5 profit, stored in USD at about N1,350/USD
-- (cost 0.004370 + profit 0.003704). With the whole-naira round-up a standard SMS is charged at N11.
begin;

update public.message_pricing set base_cost_usd = 0.004370, service_fee_usd = 0.003704, updated_at = now()
 where channel = 'sms' and country_code = 'NG';

insert into public.message_rate_history
  (channel, country_code, provider_key, segment_type, base_cost_usd, service_fee_usd, tax_pct, effective_from, change_reason)
select channel, country_code, provider, segment_type, base_cost_usd, service_fee_usd, tax_pct, now(),
       'Termii local rate NGN 5.90 per SMS at about N1,350/USD, plus N5 profit'
from public.message_pricing where channel = 'sms' and country_code = 'NG';

commit;
