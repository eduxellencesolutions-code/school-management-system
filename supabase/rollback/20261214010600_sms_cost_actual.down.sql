begin;
update public.message_pricing set base_cost_usd = 0.0059, service_fee_usd = 0.0037, updated_at = now()
 where channel = 'sms' and country_code = 'NG';
commit;
