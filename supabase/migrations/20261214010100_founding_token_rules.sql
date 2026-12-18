-- Founding 500: a referred, first-time school pays the token at its first result generation.
-- Schools that already paid the token under the old activation flow keep access until their promo ends (plus grace).
begin;

create or replace function public.is_founding_token_eligible(p_organization_id uuid)
returns boolean language sql stable security definer set search_path to 'public','pg_temp'
as $$
  select exists (
    select 1 from public.referrals r
    where r.organization_id = p_organization_id and r.referral_code is not null and r.status::text in ('pending', 'qualified')
  )
  and not exists (
    select 1 from public.subscription_invoices i
    where i.organization_id = p_organization_id and i.billing_status::text = 'paid'
  )
  and not exists (
    select 1 from public.founding500_enrollments e
    where e.organization_id = p_organization_id and coalesce(e.amount_paid, 0) > 0
  );
$$;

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
    raise notice '_entitlement_decision already patched; skipping';
  elsif position(needle in d) = 0 then
    raise exception 'payment_required line not found in _entitlement_decision';
  else
    execute replace(d, needle, repl);
  end if;
end $do$;

commit;
