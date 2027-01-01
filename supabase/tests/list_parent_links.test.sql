-- The parent links list reports set-up from the sign-in identity and code status from the hashed codes. Rolls back.
begin;

do $t$
declare
  v_org uuid; v_admin uuid; v_l uuid; v_name text; v_auth uuid; v_p uuid; r jsonb; e jsonb; c text;
begin
  select o.id into v_org from public.organizations o
   where o.type::text = 'school'
     and exists (select 1 from public.users a where a.organization_id = o.id and a.role::text = 'admin')
     and exists (select 1 from public.learners l where l.organization_id = o.id and l.is_active = true)
   limit 1;
  if v_org is null then raise notice 'SKIPPED: no school with an administrator and a learner'; return; end if;
  select id into v_admin from public.users where organization_id = v_org and role::text = 'admin' limit 1;
  select l.id, lower(l.first_name) into v_l, v_name from public.learners l
   where l.organization_id = v_org and l.is_active = true and coalesce(btrim(l.first_name), '') <> '' limit 1;
  select id into v_auth from auth.users limit 1;

  insert into public.parent_accounts (full_name, email, phone, auth_user_id, access_code_active, access_code)
    values ('List Test Parent', 'list.test@example.com', '08037770001', v_auth, true, null) returning id into v_p;
  insert into public.parent_learner_links (parent_id, learner_id) values (v_p, v_l);

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);

  r := public.list_parent_links(v_name);
  select p into e from jsonb_array_elements(r->'learners') l, jsonb_array_elements(l->'parents') p where p->>'parent_id' = v_p::text;
  assert e is not null, 'the parent is listed';
  assert (e->>'setup_complete')::boolean, 'set up means a sign-in identity exists, not a plain-text code';
  assert e->>'code_status' = 'none', 'no code yet';

  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  c := public.parent_issue_code(v_p, 30, 'publication', v_admin);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  r := public.list_parent_links(v_name);
  select p into e from jsonb_array_elements(r->'learners') l, jsonb_array_elements(l->'parents') p where p->>'parent_id' = v_p::text;
  assert e->>'code_status' = 'active' and e->>'code_expires_at' is not null, 'an issued code shows as active with its expiry';
  assert not (e::text like '%' || c || '%'), 'the code itself is never returned';

  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  update public.parent_access_codes set expires_at = now() - interval '1 minute' where parent_id = v_p and revoked_at is null;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  r := public.list_parent_links(v_name);
  select p into e from jsonb_array_elements(r->'learners') l, jsonb_array_elements(l->'parents') p where p->>'parent_id' = v_p::text;
  assert e->>'code_status' = 'expired', 'an expired code shows as expired';

  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end
$t$;

select 'PARENT LINKS LIST TESTS PASSED' as result;
rollback;
