-- Build contacts from existing guardian details on student records.
begin;

create or replace function public.normalize_phone_e164(p_raw text, p_default_cc text default '234')
returns text language sql immutable as $$
  with c as (select regexp_replace(coalesce(p_raw, ''), '[^0-9+]', '', 'g') as s)
  select case
    when s ~ '^\+[1-9][0-9]{9,14}$' then s
    when s ~ '^00[1-9][0-9]{9,14}$' then '+' || substr(s, 3)
    when s ~ '^0[0-9]{10}$' and p_default_cc = '234' then '+234' || substr(s, 2)
    when s ~ '^234[0-9]{10}$' then '+' || s
    else null end
  from c;
$$;

create or replace function public.sync_contacts_from_learners(p_org uuid)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_added int := 0; v_invalid int := 0; v_missing int := 0;
begin
  if auth.uid() is not null then
    if public.get_my_org_id() is distinct from p_org
       or public.get_my_role()::text not in ('proprietor','admin','school_admin','principal') then
      raise exception 'Not authorized' using errcode = '42501';
    end if;
  end if;

  with src as (
    select distinct on (public.normalize_phone_e164(l.guardian_phone))
           l.id as learner_id,
           public.normalize_phone_e164(l.guardian_phone) as phone,
           nullif(btrim(l.guardian_name), '') as gname
    from public.learners l
    where l.organization_id = p_org and l.is_active
      and public.normalize_phone_e164(l.guardian_phone) is not null
    order by public.normalize_phone_e164(l.guardian_phone), l.id
  ), ins as (
    insert into public.contacts (organization_id, contact_type, first_name, display_name, phone_e164,
                                 learner_id, source, tags, is_active, created_by)
    select p_org, 'guardian', coalesce(gname, 'Parent/Guardian'), coalesce(gname, 'Parent/Guardian'),
           phone, learner_id, 'learner_record', '{}', true, auth.uid()
    from src
    on conflict (organization_id, phone_e164) do nothing
    returning 1
  )
  select count(*) into v_added from ins;

  select count(*) into v_invalid from public.learners l
   where l.organization_id = p_org and l.is_active
     and coalesce(btrim(l.guardian_phone), '') <> '' and public.normalize_phone_e164(l.guardian_phone) is null;
  select count(*) into v_missing from public.learners l
   where l.organization_id = p_org and l.is_active and coalesce(btrim(l.guardian_phone), '') = '';

  return jsonb_build_object('added', v_added, 'invalid_numbers', v_invalid, 'missing_numbers', v_missing);
end $$;

revoke all on function public.normalize_phone_e164(text, text) from public, anon;
revoke all on function public.sync_contacts_from_learners(uuid) from public, anon;
grant execute on function public.normalize_phone_e164(text, text) to authenticated, service_role;
grant execute on function public.sync_contacts_from_learners(uuid) to authenticated, service_role;

commit;
