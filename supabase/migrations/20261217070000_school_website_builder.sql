-- School website builder: foundation (tables, RLS, public read function, media bucket)
begin;

create or replace function public.can_manage_website()
returns boolean language sql stable security definer
set search_path to 'public', 'pg_temp'
as $$
  select exists (
    select 1 from public.users u join public.organizations o on o.id = u.organization_id
    where u.id = auth.uid()
      and (u.role::text = 'admin'
           or (o.type::text = 'school' and u.role::text in ('proprietor','school_admin','principal')))
  )
$$;
revoke all on function public.can_manage_website() from public, anon;
grant execute on function public.can_manage_website() to authenticated;

create table public.school_sites (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  template_key text not null default 'modern' check (template_key ~ '^[a-z0-9_]{2,40}$'),
  draft_content jsonb not null default '{}'::jsonb
    check (jsonb_typeof(draft_content) = 'object' and pg_column_size(draft_content) <= 262144),
  published_version_id uuid,
  is_published boolean not null default false,
  draft_updated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.school_site_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  version_no integer not null,
  template_key text not null,
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  published_by uuid references public.users(id) on delete set null,
  published_at timestamptz not null default now(),
  unique (organization_id, version_no)
);

alter table public.school_sites
  add constraint school_sites_published_version_fk
  foreign key (published_version_id) references public.school_site_versions(id) on delete set null;

create table public.school_site_media (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  storage_path text not null unique check (storage_path like organization_id::text || '/%'),
  file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  alt_text text not null default '' check (length(alt_text) <= 300),
  caption text not null default '' check (length(caption) <= 500),
  album text not null default 'general' check (length(album) <= 60),
  sort_order integer not null default 0,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index school_site_media_org_album_idx on public.school_site_media (organization_id, album, sort_order);

alter table public.school_sites enable row level security;
alter table public.school_site_versions enable row level security;
alter table public.school_site_media enable row level security;

revoke all on public.school_sites, public.school_site_versions, public.school_site_media from anon;
revoke insert, update, delete on public.school_sites, public.school_site_versions from authenticated;

create policy school_sites_select on public.school_sites for select to authenticated
  using (public.is_super_admin() or (organization_id = public.get_my_org_id() and public.can_manage_website()));
create policy school_site_versions_select on public.school_site_versions for select to authenticated
  using (public.is_super_admin() or (organization_id = public.get_my_org_id() and public.can_manage_website()));
create policy school_site_media_all on public.school_site_media for all to authenticated
  using (organization_id = public.get_my_org_id() and public.can_manage_website())
  with check (organization_id = public.get_my_org_id() and public.can_manage_website());

create or replace function public.save_school_site_draft(p_template_key text, p_content jsonb)
returns public.school_sites language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_org uuid := public.get_my_org_id(); v_row public.school_sites;
begin
  if v_org is null then raise exception 'No organization context' using errcode = 'insufficient_privilege'; end if;
  if not public.can_manage_website() then raise exception 'Not allowed to manage the website' using errcode = 'insufficient_privilege'; end if;
  if p_content is null or jsonb_typeof(p_content) <> 'object' then raise exception 'Invalid content'; end if;
  if pg_column_size(p_content) > 262144 then raise exception 'Content is too large'; end if;
  insert into public.school_sites (organization_id, template_key, draft_content, draft_updated_by)
  values (v_org, coalesce(nullif(trim(p_template_key), ''), 'modern'), p_content, auth.uid())
  on conflict (organization_id) do update
    set template_key = excluded.template_key, draft_content = excluded.draft_content,
        draft_updated_by = excluded.draft_updated_by, updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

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
  return v_ver;
end $$;

create or replace function public.unpublish_school_site()
returns boolean language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_org uuid := public.get_my_org_id();
begin
  if v_org is null then raise exception 'No organization context' using errcode = 'insufficient_privilege'; end if;
  if not public.can_manage_website() then raise exception 'Not allowed to manage the website' using errcode = 'insufficient_privilege'; end if;
  update public.school_sites set is_published = false, updated_at = now() where organization_id = v_org;
  return found;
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
  return v_row;
end $$;

revoke all on function public.save_school_site_draft(text, jsonb), public.publish_school_site(),
  public.unpublish_school_site(), public.restore_school_site_version(uuid) from public, anon;
grant execute on function public.save_school_site_draft(text, jsonb), public.publish_school_site(),
  public.unpublish_school_site(), public.restore_school_site_version(uuid) to authenticated;

-- The only way a visitor reads website content: published snapshot, for a verified hostname.
create or replace function public.get_public_site(p_hostname text)
returns jsonb language plpgsql stable security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_org uuid; v_result jsonb;
begin
  select r.organization_id into v_org
  from public.resolve_organization_by_hostname(lower(trim(p_hostname))) r limit 1;
  if v_org is null then return null; end if;

  select jsonb_build_object(
           'template_key', v.template_key,
           'content', v.content,
           'published_at', v.published_at,
           'white_label', public._addon_effective(v_org, 'white_label'),
           'org', jsonb_build_object('name', o.name, 'logo_url', o.logo_url, 'motto', o.motto))
    into v_result
  from public.school_sites s
  join public.school_site_versions v on v.id = s.published_version_id
  join public.organizations o on o.id = s.organization_id
  where s.organization_id = v_org and s.is_published;

  return v_result;
end $$;
revoke all on function public.get_public_site(text) from public;
grant execute on function public.get_public_site(text) to anon, authenticated;

-- Public media bucket: website photos only, never private documents
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy site_media_select on storage.objects for select to authenticated
  using (bucket_id = 'site-media' and (storage.foldername(name))[1] = public.get_my_org_id()::text and public.can_manage_website());
create policy site_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and (storage.foldername(name))[1] = public.get_my_org_id()::text and public.can_manage_website());
create policy site_media_update on storage.objects for update to authenticated
  using (bucket_id = 'site-media' and (storage.foldername(name))[1] = public.get_my_org_id()::text and public.can_manage_website())
  with check (bucket_id = 'site-media' and (storage.foldername(name))[1] = public.get_my_org_id()::text and public.can_manage_website());
create policy site_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and (storage.foldername(name))[1] = public.get_my_org_id()::text and public.can_manage_website());

-- Table access (this project does not grant default privileges)
grant select, insert, update, delete on public.school_sites, public.school_site_versions, public.school_site_media to service_role;
grant select on public.school_sites, public.school_site_versions to authenticated;
grant select, insert, update, delete on public.school_site_media to authenticated;

commit;
