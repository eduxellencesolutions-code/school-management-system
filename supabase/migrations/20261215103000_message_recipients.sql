-- Who can be messaged, with the student and class details used in merge fields. Service role only.
begin;

create or replace function public.message_recipients(
  p_org uuid,
  p_contact_ids uuid[] default null,
  p_group_ids uuid[] default null,
  p_limit integer default 2000
)
returns table (contact_id uuid, phone_e164 text, display_name text, learners jsonb)
language sql stable security definer set search_path to 'public','pg_temp' as $$
  with l as (
    select public.normalize_phone_e164(le.guardian_phone) as phone,
           le.group_id as gid,
           jsonb_build_object('n', btrim(concat_ws(' ', le.first_name, le.last_name)), 'g', le.group_id, 'gn', g.name) as j
    from public.learners le
    left join public.groups g on g.id = le.group_id
    where le.organization_id = p_org and le.is_active
  ), agg as (
    select phone,
           jsonb_agg(j order by j->>'n') as learners,
           array_remove(array_agg(distinct gid), null) as gids
    from l
    where phone is not null
    group by phone
  )
  select c.id, c.phone_e164, c.display_name, coalesce(a.learners, '[]'::jsonb)
  from public.contacts c
  left join agg a on a.phone = c.phone_e164
  where c.organization_id = p_org and c.is_active
    and (p_contact_ids is null or c.id = any(p_contact_ids))
    and (p_group_ids is null or a.gids && p_group_ids)
  order by c.display_name, c.id
  limit greatest(least(coalesce(p_limit, 2000), 5000), 1);
$$;

create or replace function public.group_recipient_counts(p_org uuid)
returns table (group_id uuid, learners integer, guardians integer)
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select g.id,
         count(le.id)::int,
         count(distinct public.normalize_phone_e164(le.guardian_phone))::int
  from public.groups g
  left join public.learners le on le.group_id = g.id and le.is_active and le.organization_id = p_org
  where g.organization_id = p_org and g.is_active
  group by g.id;
$$;

revoke all on function public.message_recipients(uuid, uuid[], uuid[], integer) from public, anon, authenticated;
revoke all on function public.group_recipient_counts(uuid) from public, anon, authenticated;
grant execute on function public.message_recipients(uuid, uuid[], uuid[], integer) to service_role;
grant execute on function public.group_recipient_counts(uuid) to service_role;

commit;
