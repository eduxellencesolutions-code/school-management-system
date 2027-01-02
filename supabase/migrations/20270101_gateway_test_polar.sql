alter table public.gateway_test_runs drop constraint if exists gateway_test_runs_gateway_check;
alter table public.gateway_test_runs add constraint gateway_test_runs_gateway_check
  check (gateway = any (array['paystack'::text, 'flutterwave'::text, 'polar'::text]));

CREATE OR REPLACE FUNCTION public.create_gateway_test_run(p_gateway text, p_currency text, p_amount numeric, p_reference text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v public.gateway_test_runs;
begin
  if auth.uid() is not null and not public.is_super_admin() then raise exception 'Only a Super Admin can run gateway tests' using errcode = '42501'; end if;
  if p_gateway not in ('paystack','flutterwave','polar') then raise exception 'Unknown gateway'; end if;
  if p_currency !~ '^[A-Z]{3}$' then raise exception 'Invalid currency'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > (case when p_currency = 'NGN' then 5000 else 50 end) then
    raise exception 'Test amounts must be above 0 and at most 5000 NGN or 50 in any other currency'; end if;
  insert into public.gateway_test_runs (gateway, currency, amount, reference, created_by) values (p_gateway, p_currency, p_amount, p_reference, auth.uid()) returning * into v;
  perform public.log_platform_action(auth.uid(), 'gateway_test_started', 'payment_gateway', p_gateway || ':' || p_currency, p_reference, jsonb_build_object('amount', p_amount));
  return to_jsonb(v);
end;
$function$;