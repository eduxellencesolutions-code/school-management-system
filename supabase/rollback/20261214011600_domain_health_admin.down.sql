begin;
drop function if exists public.admin_domain_health();
drop function if exists public.admin_addons_summary();
drop function if exists public.admin_addons_overview();
drop function if exists public.record_domain_health(uuid,boolean,text,boolean,timestamptz,text,integer);
drop function if exists public.list_domains_to_monitor();
drop table if exists public.domain_health;
commit;
