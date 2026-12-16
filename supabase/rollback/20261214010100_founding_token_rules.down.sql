-- Removes the promo grandfathering patch. The previous is_founding_token_eligible() text is not stored here:
-- restore it from the baseline schema dump taken before this migration.
begin;
do $do$
declare
  d text;
  needle text := $n$return jsonb_build_object('allowed', false, 'reason', 'payment_required');$n$;
  repl text := $r$
    if exists (select 1 from public.founding500_enrollments e
                where e.organization_id = p_org_id and e.status = 'active' and e.promo_expires_at is not null
                  and e.promo_expires_at + make_interval(days => coalesce((select (pc.value #>> '{}')::int from public.pricing_config pc where pc.key = 'result_grace_days'), 30)) > now()) then
      return jsonb_build_object('allowed', true, 'reason', null, 'state', 'founding_promo');
    end if;
    return jsonb_build_object('allowed', false, 'reason', 'payment_required');$r$;
begin
  select pg_get_functiondef(p.oid) into d
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_entitlement_decision';
  if position(repl in d) > 0 then
    execute replace(d, repl, needle);
  end if;
end $do$;
commit;
