-- Administrators change their own school's access-code validity and auto-notify setting through a checked function,
-- and the change is written to the audit trail.
begin;

create or replace function public.rw_update_settings(p_code_expiry_days integer, p_auto_notify boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_org uuid; v_old record;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select organization_id into v_org from public.users where id = v_uid and role::text in ('admin', 'school_admin');
  if v_org is null then raise exception 'Only a school administrator can change these settings' using errcode = '42501'; end if;
  if p_code_expiry_days is null or p_code_expiry_days < 1 or p_code_expiry_days > 365 then
    raise exception 'Access code validity must be between 1 and 365 days';
  end if;
  select code_expiry_days, auto_notify_parents into v_old from public.result_workflow_settings where organization_id = v_org;
  if not found then raise exception 'Enable the results workflow first'; end if;
  update public.result_workflow_settings
     set code_expiry_days = p_code_expiry_days, auto_notify_parents = coalesce(p_auto_notify, false), updated_at = now()
   where organization_id = v_org;
  perform public.rw_log(v_org, null, null, 'settings_changed', null, null, v_uid, public.rw_caps(v_org, v_uid, null),
    jsonb_build_object('code_expiry_days', jsonb_build_array(v_old.code_expiry_days, p_code_expiry_days),
                       'auto_notify_parents', jsonb_build_array(v_old.auto_notify_parents, coalesce(p_auto_notify, false))));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.rw_update_settings(integer, boolean) from public, anon;
grant execute on function public.rw_update_settings(integer, boolean) to authenticated, service_role;

commit;
