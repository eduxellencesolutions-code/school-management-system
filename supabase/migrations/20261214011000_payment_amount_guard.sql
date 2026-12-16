-- apply_webhook_payment must never mark an invoice paid when the gateway amount is missing or not positive.
-- Patches the live function in place (adds one guard); safe to run twice.
begin;

do $m$
declare
  r record; v_def text;
  v_anchor constant text := '''currency'', p_currency);';
  v_guard constant text := E'\n  if p_amount is null or p_amount <= 0 then\n    perform public._k12_payment_flag(null, ''invalid_amount'', v_details);\n    return query select false, null::uuid, ''invalid_amount'';\n    return;\n  end if;';
begin
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'apply_webhook_payment' loop
    v_def := pg_get_functiondef(r.oid);
    if position('invalid_amount' in v_def) > 0 then
      continue;
    end if;
    if array_length(string_to_array(v_def, v_anchor), 1) <> 2 then
      raise exception 'apply_webhook_payment: expected exactly one anchor, stopping without changes';
    end if;
    execute replace(v_def, v_anchor, v_anchor || v_guard);
  end loop;
end
$m$;

commit;
