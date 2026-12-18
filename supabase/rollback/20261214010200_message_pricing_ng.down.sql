begin;
update public.message_pricing set base_cost_usd = 0.005, service_fee_usd = 0.0025, updated_at = now()
 where channel = 'sms' and country_code = 'NG' and segment_type = 'standard';
update public.message_pricing set base_cost_usd = 0.010, service_fee_usd = 0.0025, updated_at = now()
 where channel = 'sms' and country_code = 'NG' and segment_type = 'unicode';
update public.message_pricing set base_cost_usd = 0.005, service_fee_usd = 0.0025, updated_at = now()
 where channel = 'whatsapp' and country_code = 'NG' and segment_type = 'utility';
update public.message_pricing set base_cost_usd = 0.025, service_fee_usd = 0.005, updated_at = now()
 where channel = 'whatsapp' and country_code = 'NG' and segment_type = 'marketing';
update public.message_pricing set is_active = true, updated_at = now() where country_code = '*';
commit;
