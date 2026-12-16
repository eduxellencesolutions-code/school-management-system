-- Do not run after real add-on purchases: dropping the tables removes purchase records.
begin;

do $m$
declare r record; v_def text;
  v_logo constant text := 'o.logo_url, o.colors,';
  v_logo_new constant text := 'case when public._is_k12_org(o.id) and not public._addon_effective(o.id, ''white_label'') then null else o.logo_url end, case when public._is_k12_org(o.id) and not public._addon_effective(o.id, ''white_label'') then null else o.colors end,';
  v_where constant text := 'and d.activated_at is not null';
  v_where_new constant text := E'and d.activated_at is not null\n    and (d.domain_type::text <> ''custom_domain'' or not public._is_k12_org(o.id) or public._addon_effective(o.id, ''custom_domain''))';
begin
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'resolve_organization_by_hostname' loop
    v_def := replace(pg_get_functiondef(r.oid), E'\r', '');
    execute replace(replace(v_def, v_logo_new, v_logo), v_where_new, v_where);
  end loop;
end
$m$;

do $m$
declare
  r record; v_def text;
  v_branch constant text := E'if v_inv.invoice_kind = ''addon'' then\n    return query select * from public.apply_addon_payment(v_webhook_id, v_inv.id, p_gateway::text, p_gateway_ref, p_amount, p_currency, p_event_type, v_details);\n    return;\n  end if;\n\n  ';
  v_add_gate constant text := E'if p_domain_type = ''custom_domain'' and public._is_k12_org(v_org_id)\n     and not public._addon_effective(v_org_id, ''custom_domain'') then\n    raise exception ''A Custom Domain or White-Label add-on is required to add a custom domain'' using errcode = ''insufficient_privilege'';\n  end if;\n\n  ';
  v_act_gate constant text := E'if v_row.domain_type::text = ''custom_domain'' and public._is_k12_org(v_row.organization_id)\n     and not public._addon_effective(v_row.organization_id, ''custom_domain'') then\n    raise exception ''A Custom Domain or White-Label add-on is required to activate a custom domain'' using errcode = ''insufficient_privilege'';\n  end if;\n\n  ';
begin
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('apply_webhook_payment','add_organization_domain','activate_organization_domain',
                             'deactivate_organization_domain','delete_organization_domain','set_primary_organization_domain') loop
    v_def := replace(pg_get_functiondef(r.oid), E'\r', '');
    v_def := replace(v_def, v_branch, '');
    v_def := replace(v_def, v_add_gate, '');
    v_def := replace(v_def, v_act_gate, '');
    v_def := replace(v_def, 'not public.can_manage_domains()', 'get_my_role() is distinct from ''admin''');
    execute v_def;
  end loop;
end
$m$;

drop function if exists public.get_my_addons();
drop function if exists public.apply_addon_payment(uuid,uuid,text,text,numeric,text,text,jsonb);
drop function if exists public._log_addon_event(uuid,text,text,uuid,jsonb);
drop function if exists public._addon_effective(uuid,text);
drop function if exists public._addon_effective_at(uuid,text,timestamptz);
drop function if exists public._addon_status_at(uuid,text,timestamptz);
drop function if exists public._addon_grace_days(text,text);
drop function if exists public._is_k12_org(uuid);
drop function if exists public.can_manage_domains();
drop function if exists public.is_billing_admin();
drop table if exists public.addon_events;
drop table if exists public.organization_addons;
drop table if exists public.addon_catalog;

alter table public.subscription_invoices drop constraint if exists subscription_invoices_kind_check;
-- snapshot_id is left nullable on purpose: restoring NOT NULL fails if add-on invoices exist.
alter table public.subscription_invoices drop column if exists addon_period, drop column if exists addon_key, drop column if exists invoice_kind;
commit;
