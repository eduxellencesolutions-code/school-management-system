-- When a school's custom domain is no longer covered by an add-on, visitors are sent to the school's
-- Eduxellence address. Nothing is changed or deleted; renewing restores the custom domain at once.
begin;

create or replace function public.get_custom_domain_fallback(p_hostname text) returns text
language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
declare v_org uuid; v_sub text;
begin
  select d.organization_id into v_org
    from public.organization_domains d
   where d.hostname = lower(trim(p_hostname))
     and d.domain_type::text = 'custom_domain'
     and d.verification_status = 'verified'
     and d.activated_at is not null and d.deactivated_at is null
   limit 1;
  if v_org is null then return null; end if;
  if not public._is_k12_org(v_org) or public._addon_effective(v_org, 'custom_domain') then return null; end if;

  select s.hostname into v_sub
    from public.organization_domains s
   where s.organization_id = v_org
     and s.domain_type::text = 'eduxellence_subdomain'
     and s.verification_status = 'verified'
     and s.activated_at is not null and s.deactivated_at is null
   order by s.is_primary desc, s.activated_at
   limit 1;

  return coalesce(v_sub, 'results.eduxellence.org');
end;
$$;

revoke all on function public.get_custom_domain_fallback(text) from public;
grant execute on function public.get_custom_domain_fallback(text) to anon, authenticated, service_role;

commit;
