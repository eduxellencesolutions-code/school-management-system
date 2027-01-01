-- Parent links screen: "sign-in ready" no longer depends on the old plain-text access_code column.
-- A parent is set up when they have a sign-in identity; the new code_status / code_expires_at come from the hashed codes table.
begin;

create or replace function public.list_parent_links(p_search text default null::text) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_org uuid := public.get_my_org_id(); v_q text := lower(btrim(coalesce(p_search, '')));
begin
  if not public._parent_link_staff() then raise exception 'You do not have permission to manage parent links.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'summary', jsonb_build_object(
      'learners', (select count(*) from public.learners l where l.organization_id = v_org and l.is_active),
      'without_parent', (select count(*) from public.learners l where l.organization_id = v_org and l.is_active and not exists (select 1 from public.parent_learner_links x where x.learner_id = l.id)),
      'parents', (select count(distinct pl.parent_id) from public.parent_learner_links pl join public.learners l on l.id = pl.learner_id where l.organization_id = v_org),
      'setup_incomplete', (select count(distinct pa.id) from public.parent_accounts pa join public.parent_learner_links pl on pl.parent_id = pa.id
                             join public.learners l on l.id = pl.learner_id where l.organization_id = v_org and pa.auth_user_id is null)),
    'learners', coalesce((select jsonb_agg(q.j order by q.nm) from (
        select lower(coalesce(l.last_name, '') || ' ' || coalesce(l.first_name, '')) as nm,
               jsonb_build_object('learner_id', l.id, 'name', btrim(coalesce(l.last_name, '') || ' ' || coalesce(l.first_name, '') || ' ' || coalesce(l.other_names, '')), 'admission_number', l.admission_number,
                 'parents', coalesce((select jsonb_agg(jsonb_build_object('parent_id', pa.id, 'name', pa.full_name, 'email', pa.email, 'phone', pa.phone, 'relationship', pl.relationship,
                                'setup_complete', (pa.auth_user_id is not null), 'code_active', coalesce(pa.access_code_active, false),
                                'code_status', coalesce((select case when c.expires_at <= now() then 'expired' else 'active' end
                                                           from public.parent_access_codes c where c.parent_id = pa.id and c.revoked_at is null), 'none'),
                                'code_expires_at', (select c.expires_at from public.parent_access_codes c where c.parent_id = pa.id and c.revoked_at is null)) order by pa.full_name)
                                from public.parent_learner_links pl join public.parent_accounts pa on pa.id = pl.parent_id where pl.learner_id = l.id), '[]'::jsonb)) as j
          from public.learners l
         where l.organization_id = v_org and l.is_active
           and ((v_q = '' and not exists (select 1 from public.parent_learner_links x where x.learner_id = l.id))
             or (v_q <> '' and (position(v_q in lower(coalesce(l.first_name, '') || ' ' || coalesce(l.last_name, '') || ' ' || coalesce(l.other_names, ''))) > 0
                                or position(v_q in lower(coalesce(l.admission_number, ''))) > 0)))
         order by 1 limit 50) q), '[]'::jsonb));
end $function$;

commit;
