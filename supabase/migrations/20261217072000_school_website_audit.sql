-- Audit logging for website publish, unpublish and restore
begin;

create or replace function public.publish_school_site()
returns public.school_site_versions language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_org uuid := public.get_my_org_id(); v_site public.school_sites; v_ver public.school_site_versions; v_no integer;
begin
  if v_org is null then raise exception 'No organization context' using errcode = 'insufficient_privilege'; end if;
  if not public.can_manage_website() then raise exception 'Not allowed to manage the website' using errcode = 'insufficient_privilege'; end if;
  select * into v_site from public.school_sites where organization_id = v_org for update;
  if not found then raise exception 'Save your draft before publishing'; end if;
  if coalesce(trim(v_site.draft_content #>> '{identity,name}'), '') = '' then
    raise exception 'Add your school name before publishing';
  end if;
  select coalesce(max(version_no), 0) + 1 into v_no from public.school_site_versions where organization_id = v_org;
  insert into public.school_site_versions (organization_id, version_no, template_key, content, published_by)
  values (v_org, v_no, v_site.template_key, v_site.draft_content, auth.uid())
  returning * into v_ver;
  update public.school_sites set published_version_id = v_ver.id, is_published = true, updated_at = now()
  where organization_id = v_org;
  insert into public.audit_logs (user_id, action, table_name, record_id, new_data, organization_id, actor_role)
  values (auth.uid(), 'website.publish', 'school_site_versions', v_ver.id,
          jsonb_build_object('version_no', v_ver.version_no, 'template_key', v_ver.template_key),
          v_org, (select u.role::text from public.users u where u.id = auth.uid()));
  return v_ver;
end $$;

create or replace function public.unpublish_school_site()
returns boolean language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_org uuid := public.get_my_org_id(); v_found boolean;
begin
  if v_org is null then raise exception 'No organization context' using errcode = 'insufficient_privilege'; end if;
  if not public.can_manage_website() then raise exception 'Not allowed to manage the website' using errcode = 'insufficient_privilege'; end if;
  update public.school_sites set is_published = false, updated_at = now() where organization_id = v_org and is_published;
  v_found := found;
  if v_found then
    insert into public.audit_logs (user_id, action, table_name, record_id, organization_id, actor_role)
    values (auth.uid(), 'website.unpublish', 'school_sites', v_org, v_org,
            (select u.role::text from public.users u where u.id = auth.uid()));
  end if;
  return v_found;
end $$;

create or replace function public.restore_school_site_version(p_version_id uuid)
returns public.school_sites language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_org uuid := public.get_my_org_id(); v_ver public.school_site_versions; v_row public.school_sites;
begin
  if v_org is null then raise exception 'No organization context' using errcode = 'insufficient_privilege'; end if;
  if not public.can_manage_website() then raise exception 'Not allowed to manage the website' using errcode = 'insufficient_privilege'; end if;
  select * into v_ver from public.school_site_versions where id = p_version_id and organization_id = v_org;
  if not found then raise exception 'Version not found'; end if;
  insert into public.school_sites (organization_id, template_key, draft_content, draft_updated_by)
  values (v_org, v_ver.template_key, v_ver.content, auth.uid())
  on conflict (organization_id) do update
    set template_key = excluded.template_key, draft_content = excluded.draft_content,
        draft_updated_by = excluded.draft_updated_by, updated_at = now()
  returning * into v_row;
  insert into public.audit_logs (user_id, action, table_name, record_id, new_data, organization_id, actor_role)
  values (auth.uid(), 'website.restore', 'school_site_versions', v_ver.id,
          jsonb_build_object('version_no', v_ver.version_no), v_org,
          (select u.role::text from public.users u where u.id = auth.uid()));
  return v_row;
end $$;

commit;
