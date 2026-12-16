begin;
do $m$
declare
  r record; v_def text;
  v_guard constant text := E'\n  if p_amount is null or p_amount <= 0 then\n    perform public._k12_payment_flag(null, ''invalid_amount'', v_details);\n    return query select false, null::uuid, ''invalid_amount'';\n    return;\n  end if;';
begin
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'apply_webhook_payment' loop
    v_def := pg_get_functiondef(r.oid);
    if position(v_guard in v_def) > 0 then
      execute replace(v_def, v_guard, '');
    end if;
  end loop;
end
$m$;
commit;
