-- Results governance, part 4: parent access credentials and wallet-backed parent notifications.
-- Access codes are generated in the database, stored only as bcrypt hashes, expire, and are rate limited.
-- Notification batches use the existing messaging wallet (queue_message / finalize_message) for charging, refunds and
-- duplicate prevention. Service-role only except the delivery report. Nothing is sent until a server route calls these.
begin;

create extension if not exists pgcrypto with schema extensions;

alter table public.result_workflow_settings
  add column if not exists code_expiry_days integer not null default 30 check (code_expiry_days between 1 and 365),
  add column if not exists auto_notify_parents boolean not null default false;

-- ---------------------------------------------------------------- tables
create table if not exists public.parent_access_codes (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parent_accounts(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  code_hash text not null,
  purpose text not null default 'publication' check (purpose in ('publication', 'replacement', 'legacy', 'manual')),
  issued_by uuid references public.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  use_count integer not null default 0
);
create unique index if not exists parent_access_codes_active_uq on public.parent_access_codes (parent_id) where revoked_at is null;

create table if not exists public.parent_auth_attempts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('login', 'replacement')),
  identifier_key text not null,
  ip_key text,
  succeeded boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists parent_auth_attempts_ident_idx on public.parent_auth_attempts (kind, identifier_key, created_at desc);
create index if not exists parent_auth_attempts_ip_idx on public.parent_auth_attempts (kind, ip_key, created_at desc);

create table if not exists public.result_notification_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  publication_id uuid not null references public.result_publications(id),
  run_id uuid not null references public.result_runs(id) on delete cascade,
  kind text not null check (kind in ('published', 'corrected')),
  status text not null default 'pending' check (status in ('pending', 'pending_funds', 'processing', 'completed', 'partial', 'failed')),
  recipient_count integer not null default 0,
  skipped_count integer not null default 0,
  gaps jsonb not null default '{}'::jsonb,
  estimated_cost_ngn numeric(14, 2),
  balance_ngn numeric(14, 2),
  fx_rate numeric(18, 8),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (publication_id, kind)
);

create table if not exists public.result_notification_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.result_notification_batches(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  parent_id uuid not null references public.parent_accounts(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  phone_e164 text,
  learner_ids uuid[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'queued', 'sent', 'delivered', 'failed', 'skipped')),
  reason text,
  message_id uuid references public.messages(id) on delete set null,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, parent_id)
);
create index if not exists result_notification_items_msg_idx on public.result_notification_items (message_id);

-- Holds a code only until the provider accepts the message; a trigger then deletes it. Never readable by users.
create table if not exists public.parent_code_outbox (
  message_id uuid primary key references public.messages(id) on delete cascade,
  parent_id uuid not null references public.parent_accounts(id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now()
);

do $rls$
declare t text;
begin
  foreach t in array array['parent_access_codes', 'parent_auth_attempts', 'parent_code_outbox'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['result_notification_batches', 'result_notification_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $rls$;

drop policy if exists rw_batches_read on public.result_notification_batches;
create policy rw_batches_read on public.result_notification_batches for select to authenticated
  using (organization_id = public.get_my_org_id() and public.rw_can_view_org_history(organization_id));
drop policy if exists rw_items_read on public.result_notification_items;
create policy rw_items_read on public.result_notification_items for select to authenticated
  using (organization_id = public.get_my_org_id() and public.rw_can_view_org_history(organization_id));

-- ---------------------------------------------------------------- parent credentials
create or replace function public.parent_new_code() returns text
language plpgsql volatile set search_path = public, extensions, pg_temp as $$
declare chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := extensions.gen_random_bytes(8); r text := ''; i int;
begin
  for i in 0..7 loop r := r || substr(chars, (get_byte(b, i) % 32) + 1, 1); end loop;
  return r;
end $$;

create or replace function public.parent_issue_code(p_parent uuid, p_days integer default null, p_purpose text default 'publication',
                                                    p_actor uuid default null) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_code text; v_org uuid; v_days int;
begin
  if not exists (select 1 from public.parent_accounts where id = p_parent) then raise exception 'Parent account not found'; end if;
  select l.organization_id into v_org from public.parent_learner_links pll join public.learners l on l.id = pll.learner_id
   where pll.parent_id = p_parent limit 1;
  v_days := coalesce(p_days, (select s.code_expiry_days from public.result_workflow_settings s where s.organization_id = v_org), 30);
  update public.parent_access_codes set revoked_at = now() where parent_id = p_parent and revoked_at is null;
  v_code := public.parent_new_code();
  insert into public.parent_access_codes (parent_id, organization_id, code_hash, purpose, issued_by, expires_at)
  values (p_parent, v_org, extensions.crypt(v_code, extensions.gen_salt('bf', 8)), p_purpose, p_actor, now() + make_interval(days => v_days));
  return v_code;
end $$;

create or replace function public.parent_verify_login(p_identifier text, p_code text, p_ip text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_id text := lower(btrim(coalesce(p_identifier, ''))); v_phone text; v_key text; v_ipk text; v_code text := upper(btrim(coalesce(p_code, '')));
  v_fail int; v_ipfail int; r record;
begin
  v_phone := public.normalize_phone_e164(p_identifier);
  v_key := encode(sha256(convert_to(coalesce(v_phone, v_id), 'UTF8')), 'hex');
  v_ipk := case when coalesce(p_ip, '') = '' then null else encode(sha256(convert_to(p_ip, 'UTF8')), 'hex') end;

  select count(*) into v_fail from public.parent_auth_attempts
   where kind = 'login' and identifier_key = v_key and not succeeded and created_at > now() - interval '15 minutes';
  if v_fail >= 5 then return jsonb_build_object('ok', false, 'error', 'locked', 'retry_after_seconds', 900); end if;
  if v_ipk is not null then
    select count(*) into v_ipfail from public.parent_auth_attempts
     where kind = 'login' and ip_key = v_ipk and not succeeded and created_at > now() - interval '15 minutes';
    if v_ipfail >= 30 then return jsonb_build_object('ok', false, 'error', 'locked', 'retry_after_seconds', 900); end if;
  end if;

  if v_code <> '' and (v_phone is not null or position('@' in v_id) > 0) then
    for r in
      select pa.id, pa.full_name, pa.auth_user_id, pc.id as code_id, pc.code_hash, pc.organization_id
        from public.parent_accounts pa
        join public.parent_access_codes pc on pc.parent_id = pa.id and pc.revoked_at is null and pc.expires_at > now()
       where coalesce(pa.access_code_active, false) and pa.auth_user_id is not null
         and ((v_phone is not null and public.normalize_phone_e164(pa.phone) = v_phone)
              or (position('@' in v_id) > 0 and lower(pa.email) = v_id))
    loop
      if extensions.crypt(v_code, r.code_hash) = r.code_hash then
        update public.parent_access_codes set last_used_at = now(), use_count = use_count + 1 where id = r.code_id;
        insert into public.parent_auth_attempts (kind, identifier_key, ip_key, succeeded) values ('login', v_key, v_ipk, true);
        return jsonb_build_object('ok', true, 'parent_id', r.id, 'auth_user_id', r.auth_user_id, 'full_name', r.full_name,
                                  'organization_id', r.organization_id);
      end if;
    end loop;
  end if;
  insert into public.parent_auth_attempts (kind, identifier_key, ip_key, succeeded) values ('login', v_key, v_ipk, false);
  return jsonb_build_object('ok', false, 'error', 'invalid');
end $$;

create or replace function public.parent_request_replacement(p_identifier text, p_ip text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_id text := lower(btrim(coalesce(p_identifier, ''))); v_phone text; v_key text; v_ipk text; v_n int; v_ipn int; v_c jsonb;
begin
  v_phone := public.normalize_phone_e164(p_identifier);
  v_key := encode(sha256(convert_to(coalesce(v_phone, v_id), 'UTF8')), 'hex');
  v_ipk := case when coalesce(p_ip, '') = '' then null else encode(sha256(convert_to(p_ip, 'UTF8')), 'hex') end;
  select count(*) into v_n from public.parent_auth_attempts where kind = 'replacement' and identifier_key = v_key and created_at > now() - interval '24 hours';
  if v_n >= 3 then return jsonb_build_object('ok', false, 'error', 'limited'); end if;
  if v_ipk is not null then
    select count(*) into v_ipn from public.parent_auth_attempts where kind = 'replacement' and ip_key = v_ipk and created_at > now() - interval '24 hours';
    if v_ipn >= 20 then return jsonb_build_object('ok', false, 'error', 'limited'); end if;
  end if;
  insert into public.parent_auth_attempts (kind, identifier_key, ip_key, succeeded) values ('replacement', v_key, v_ipk, false);
  select coalesce(jsonb_agg(jsonb_build_object('parent_id', pa.id, 'organization_id', x.organization_id, 'phone_e164', public.normalize_phone_e164(pa.phone))), '[]'::jsonb)
    into v_c
    from public.parent_accounts pa
    left join lateral (select l.organization_id from public.parent_learner_links pll join public.learners l on l.id = pll.learner_id
                        where pll.parent_id = pa.id limit 1) x on true
   where coalesce(pa.access_code_active, false) and pa.auth_user_id is not null and public.normalize_phone_e164(pa.phone) is not null
     and ((v_phone is not null and public.normalize_phone_e164(pa.phone) = v_phone) or (position('@' in v_id) > 0 and lower(pa.email) = v_id));
  return jsonb_build_object('ok', true, 'candidates', v_c);
end $$;

-- Existing parents keep working: hash their current codes (180 days), so nobody is locked out by the change.
insert into public.parent_access_codes (parent_id, organization_id, code_hash, purpose, expires_at)
select pa.id,
       (select l.organization_id from public.parent_learner_links pll join public.learners l on l.id = pll.learner_id where pll.parent_id = pa.id limit 1),
       extensions.crypt(upper(btrim(pa.access_code)), extensions.gen_salt('bf', 8)), 'legacy', now() + interval '180 days'
  from public.parent_accounts pa
 where pa.access_code is not null and btrim(pa.access_code) <> ''
   and not exists (select 1 from public.parent_access_codes x where x.parent_id = pa.id and x.revoked_at is null);

-- ---------------------------------------------------------------- notification helpers
create or replace function public.rw_notification_body(p_kind text, p_school text, p_term text, p_session text, p_link text) returns text
language sql stable as $$
  select case when p_kind = 'corrected'
    then format('Dear Parent/Guardian, a previously published result at %s has been updated. Please log in at %s to view it. If your access code has expired, request a new one on that page.', p_school, p_link)
    else format('Dear Parent/Guardian, the %s %s results for %s have been published. You can access your ward''s result securely through %s. Your access code is: {access_code}. Please keep this code confidential.', p_school, p_term, p_session, p_link)
  end;
$$;

create or replace function public.rw_notification_segments(p_body text) returns integer
language sql immutable as $$
  with t as (select replace(p_body, '{access_code}', 'XXXXXXXX') as s)
  select case when s ~ '[^\x01-\x7F]' then case when length(s) <= 70 then 1 else ceil(length(s) / 67.0)::int end
              else case when length(s) <= 160 then 1 else ceil(length(s) / 153.0)::int end end
    from t;
$$;

create or replace function public.rw_prepare_batch(p_publication uuid, p_kind text, p_actor uuid) returns public.result_notification_batches
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_pub public.result_publications%rowtype; v_batch public.result_notification_batches%rowtype; v_gap int; v_skipped int; v_pending int;
begin
  select * into v_pub from public.result_publications where id = p_publication;
  if not found then raise exception 'Publication not found'; end if;
  select * into v_batch from public.result_notification_batches where publication_id = p_publication and kind = p_kind;
  if found then return v_batch; end if;
  if p_kind not in ('published', 'corrected') then raise exception 'Unknown notification kind'; end if;
  if p_kind = 'corrected' and not coalesce((v_pub.change_summary->>'material')::boolean, false) then raise exception 'no_material_change'; end if;

  insert into public.result_notification_batches (organization_id, publication_id, run_id, kind, created_by)
  values (v_pub.organization_id, p_publication, v_pub.run_id, p_kind, p_actor) returning * into v_batch;

  insert into public.result_notification_items (batch_id, organization_id, parent_id, phone_e164, learner_ids, status, reason)
  select v_batch.id, v_pub.organization_id, pa.id, public.normalize_phone_e164(pa.phone), array_agg(distinct pll.learner_id),
         case when not coalesce(pa.access_code_active, false) or public.normalize_phone_e164(pa.phone) is null or pa.auth_user_id is null
              then 'skipped' else 'pending' end,
         case when not coalesce(pa.access_code_active, false) then 'portal_disabled'
              when public.normalize_phone_e164(pa.phone) is null then 'no_phone'
              when pa.auth_user_id is null then 'account_not_ready' end
    from public.parent_learner_links pll
    join public.parent_accounts pa on pa.id = pll.parent_id
   where pll.learner_id in (
           select r.learner_id from public.published_learner_results r
            where r.publication_id = p_publication
              and (p_kind = 'published' or r.learner_id::text in (select jsonb_array_elements_text(v_pub.change_summary->'changed_learner_ids'))))
   group by pa.id, pa.access_code_active, pa.phone, pa.auth_user_id;

  select count(*) into v_gap from public.published_learner_results r
   where r.publication_id = p_publication
     and (p_kind = 'published' or r.learner_id::text in (select jsonb_array_elements_text(v_pub.change_summary->'changed_learner_ids')))
     and not exists (select 1 from public.parent_learner_links pll where pll.learner_id = r.learner_id);
  select count(*) filter (where status = 'skipped'), count(*) filter (where status = 'pending') into v_skipped, v_pending
    from public.result_notification_items where batch_id = v_batch.id;
  update public.result_notification_batches
     set gaps = jsonb_build_object('students_without_linked_parent', v_gap), recipient_count = v_pending, skipped_count = v_skipped
   where id = v_batch.id returning * into v_batch;
  return v_batch;
end $$;

create or replace function public.rw_sync_batch(p_batch uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare b public.result_notification_batches%rowtype; c record; v_status text;
begin
  select * into b from public.result_notification_batches where id = p_batch for update;
  if not found then return jsonb_build_object('ok', false); end if;
  update public.result_notification_items i
     set status = case m.status::text when 'queued' then 'queued' when 'processing' then 'queued' when 'submitted' then 'sent'
                                      when 'sent' then 'sent' when 'delivered' then 'delivered' when 'read' then 'delivered' else 'failed' end,
         reason = case when m.status::text in ('failed', 'undelivered', 'cancelled') then left(coalesce(m.failed_reason, 'not delivered'), 200) else i.reason end,
         updated_at = now()
    from public.messages m
   where i.batch_id = p_batch and i.message_id = m.id and i.status in ('queued', 'sent');
  select count(*) filter (where status = 'pending') as pend, count(*) filter (where status = 'queued') as q,
         count(*) filter (where status in ('sent', 'delivered')) as ok, count(*) filter (where status = 'failed') as f,
         count(*) filter (where status = 'skipped') as sk, count(*) as total
    into c from public.result_notification_items where batch_id = p_batch;
  v_status := case
    when b.status = 'pending' and c.q = 0 and c.ok = 0 and c.f = 0 then 'pending'
    when c.pend > 0 and b.status = 'pending_funds' then 'pending_funds'
    when c.pend > 0 or c.q > 0 then 'processing'
    when c.f = 0 then 'completed'
    when c.ok = 0 then 'failed'
    else 'partial' end;
  update public.result_notification_batches
     set status = v_status, recipient_count = c.total - c.sk, skipped_count = c.sk, updated_at = now(),
         finished_at = case when v_status in ('completed', 'partial', 'failed') then coalesce(finished_at, now()) else null end
   where id = p_batch;
  return jsonb_build_object('ok', true, 'status', v_status, 'pending', c.pend, 'queued', c.q, 'accepted_or_delivered', c.ok, 'failed', c.f, 'skipped', c.sk);
end $$;

create or replace function public.rw_dispatch_items(p_batch uuid, p_actor uuid, p_fx numeric, p_link text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  b public.result_notification_batches%rowtype; it record; v_school text; v_term text; v_sess text; v_body text; v_segs int; v_stype text;
  v_contact uuid; v_active boolean; v_key text; v_existing uuid; v_res jsonb; v_code text; v_msg uuid; v_stopped boolean := false;
begin
  select * into b from public.result_notification_batches where id = p_batch for update;
  select coalesce(o.school_name, o.name) into v_school from public.organizations o where o.id = b.organization_id;
  select rp.report_data->>'term_name', rp.report_data->>'session_name' into v_term, v_sess
    from public.result_publications p join public.reports rp on rp.id = p.report_id where p.id = b.publication_id;
  v_body := public.rw_notification_body(b.kind, coalesce(v_school, 'your school'), coalesce(v_term, 'term'), coalesce(v_sess, 'session'), p_link);
  v_segs := public.rw_notification_segments(v_body);
  v_stype := case when v_body ~ '[^\x01-\x7F]' then 'unicode' else 'standard' end;

  for it in select * from public.result_notification_items where batch_id = p_batch and status = 'pending' order by created_at, id loop
    select id, is_active into v_contact, v_active from public.contacts where organization_id = b.organization_id and phone_e164 = it.phone_e164;
    if v_contact is null then
      insert into public.contacts (organization_id, contact_type, first_name, display_name, phone_e164, source, is_active, created_by)
      select b.organization_id, 'parent', split_part(pa.full_name, ' ', 1), pa.full_name, it.phone_e164, 'results_portal', true, p_actor
        from public.parent_accounts pa where pa.id = it.parent_id
      on conflict (organization_id, phone_e164) do nothing;
      select id, is_active into v_contact, v_active from public.contacts where organization_id = b.organization_id and phone_e164 = it.phone_e164;
    end if;
    if v_contact is null or not coalesce(v_active, false) then
      update public.result_notification_items set status = 'skipped', reason = 'contact_inactive', updated_at = now() where id = it.id;
      continue;
    end if;

    v_key := 'rw:' || b.publication_id || ':' || b.kind || ':' || it.parent_id || ':' || (it.attempts + 1);
    select id into v_existing from public.messages where organization_id = b.organization_id and idempotency_key = v_key;
    v_res := public.queue_message(b.organization_id, p_actor, 'sms', v_contact, v_body, 'academic', v_stype, v_segs, v_key, p_fx, 'result_' || b.kind);

    if coalesce((v_res->>'ok')::boolean, false) then
      v_msg := (v_res->>'message_id')::uuid;
      update public.result_notification_items
         set status = 'queued', message_id = v_msg, contact_id = v_contact, attempts = attempts + 1, reason = null, updated_at = now()
       where id = it.id;
      if b.kind = 'published' and v_existing is null then
        v_code := public.parent_issue_code(it.parent_id, null, 'publication', p_actor);
        insert into public.parent_code_outbox (message_id, parent_id, code) values (v_msg, it.parent_id, v_code) on conflict (message_id) do nothing;
      end if;
    elsif v_res->>'error' = 'insufficient_balance' then
      v_stopped := true;
      exit;
    elsif v_res->>'error' in ('suppressed', 'consent_withdrawn', 'consent_required', 'contact_not_found') then
      update public.result_notification_items set status = 'skipped', reason = v_res->>'error', updated_at = now() where id = it.id;
    else
      update public.result_notification_items
         set status = 'failed', reason = coalesce(v_res->>'error', 'error'), attempts = attempts + 1, updated_at = now() where id = it.id;
    end if;
  end loop;

  if v_stopped then
    update public.result_notification_batches set status = 'pending_funds', updated_at = now() where id = p_batch;
  end if;
  return public.rw_sync_batch(p_batch) || jsonb_build_object('stopped_for_funds', v_stopped);
end $$;

create or replace function public.rw_notification_estimate(p_publication uuid, p_kind text, p_actor uuid, p_fx numeric, p_link text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_pub public.result_publications%rowtype; b public.result_notification_batches%rowtype; v_school text; v_term text; v_sess text; v_body text;
  v_segs int; v_stype text; v_unit numeric; v_per numeric; v_n int; v_balance numeric; v_cost numeric;
begin
  select * into v_pub from public.result_publications where id = p_publication;
  if not found then raise exception 'Publication not found'; end if;
  if not public.rw_has_capacity(v_pub.organization_id, p_actor, 'publisher') then
    raise exception 'Only a school administrator (or a designated publisher) can send parent notifications' using errcode = '42501';
  end if;
  if p_fx is null or p_fx <= 0 then raise exception 'fx_unavailable'; end if;
  b := public.rw_prepare_batch(p_publication, p_kind, p_actor);
  select coalesce(o.school_name, o.name) into v_school from public.organizations o where o.id = v_pub.organization_id;
  select rp.report_data->>'term_name', rp.report_data->>'session_name' into v_term, v_sess from public.reports rp where rp.id = v_pub.report_id;
  v_body := public.rw_notification_body(p_kind, coalesce(v_school, 'your school'), coalesce(v_term, 'term'), coalesce(v_sess, 'session'), p_link);
  v_segs := public.rw_notification_segments(v_body);
  v_stype := case when v_body ~ '[^\x01-\x7F]' then 'unicode' else 'standard' end;
  v_unit := public.message_unit_price_usd('sms', 'NG', v_stype);
  if v_unit is null then raise exception 'pricing_unavailable'; end if;
  v_per := ceil(v_unit * v_segs * p_fx);
  select count(*) into v_n from public.result_notification_items where batch_id = b.id and status = 'pending';
  v_cost := v_n * v_per;
  select coalesce(w.balance, 0) into v_balance from public.wallets w where w.organization_id = v_pub.organization_id and w.currency = 'NGN';
  v_balance := coalesce(v_balance, 0);
  update public.result_notification_batches set estimated_cost_ngn = v_cost, balance_ngn = v_balance, fx_rate = p_fx, updated_at = now()
   where id = b.id and status in ('pending', 'pending_funds');
  return jsonb_build_object('batch_id', b.id, 'status', b.status, 'recipients', v_n, 'skipped', b.skipped_count, 'gaps', b.gaps,
                            'segments_per_message', v_segs, 'cost_per_message_ngn', v_per, 'estimated_cost_ngn', v_cost,
                            'balance_ngn', v_balance, 'sufficient', v_balance >= v_cost);
end $$;

create or replace function public.rw_send_notifications(p_publication uuid, p_kind text, p_actor uuid, p_fx numeric, p_link text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_est jsonb; b public.result_notification_batches%rowtype; v_org uuid;
begin
  v_est := public.rw_notification_estimate(p_publication, p_kind, p_actor, p_fx, p_link);
  select * into b from public.result_notification_batches where id = (v_est->>'batch_id')::uuid for update;
  v_org := b.organization_id;
  if not (v_est->>'sufficient')::boolean then
    update public.result_notification_batches set status = 'pending_funds', updated_at = now() where id = b.id;
    perform public.rw_notify(v_org, public.rw_users_with(v_org, 'publisher'), 'notification_funds', 'Top up your messaging wallet',
      format('Parent notifications need about NGN %s but your wallet has NGN %s. Top up to send them.', v_est->>'estimated_cost_ngn', v_est->>'balance_ngn'),
      null, jsonb_build_object('batch_id', b.id, 'link', '/messaging/wallet'));
    perform public.rw_log(v_org, b.run_id, null, 'notifications_pending_funds', null, null, p_actor, public.rw_caps(v_org, p_actor),
      jsonb_build_object('batch_id', b.id, 'required_ngn', v_est->'estimated_cost_ngn', 'balance_ngn', v_est->'balance_ngn'));
    return jsonb_build_object('ok', false, 'error', 'insufficient_balance', 'required_ngn', v_est->'estimated_cost_ngn',
                              'balance_ngn', v_est->'balance_ngn', 'batch_id', b.id);
  end if;
  update public.result_notification_batches set status = 'processing', started_at = coalesce(started_at, now()), updated_at = now() where id = b.id;
  perform public.rw_log(v_org, b.run_id, null, 'notifications_started', null, null, p_actor, public.rw_caps(v_org, p_actor),
    jsonb_build_object('batch_id', b.id, 'kind', p_kind, 'recipients', v_est->'recipients', 'estimated_cost_ngn', v_est->'estimated_cost_ngn'));
  return jsonb_build_object('ok', true, 'batch_id', b.id) || public.rw_dispatch_items(b.id, p_actor, p_fx, p_link);
end $$;

create or replace function public.rw_retry_notifications(p_batch uuid, p_actor uuid, p_fx numeric, p_link text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare b public.result_notification_batches%rowtype; n int;
begin
  select * into b from public.result_notification_batches where id = p_batch for update;
  if not found then raise exception 'Not found'; end if;
  if not public.rw_has_capacity(b.organization_id, p_actor, 'publisher') then
    raise exception 'Only a school administrator (or a designated publisher) can send parent notifications' using errcode = '42501';
  end if;
  if p_fx is null or p_fx <= 0 then raise exception 'fx_unavailable'; end if;
  update public.result_notification_items set status = 'pending', reason = null, updated_at = now()
   where batch_id = p_batch and status = 'failed' and attempts < 5;
  get diagnostics n = row_count;
  update public.result_notification_batches set status = 'processing', updated_at = now() where id = p_batch;
  perform public.rw_log(b.organization_id, b.run_id, null, 'notifications_retry', null, null, p_actor, public.rw_caps(b.organization_id, p_actor),
    jsonb_build_object('batch_id', p_batch, 'retried', n));
  return jsonb_build_object('ok', true, 'retried', n) || public.rw_dispatch_items(p_batch, p_actor, p_fx, p_link);
end $$;

create or replace function public.rw_notification_report(p_batch uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare v_uid uuid := auth.uid(); b public.result_notification_batches%rowtype; v_counts jsonb; v_charged numeric; v_refunded numeric; v_failed jsonb;
begin
  if v_uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select * into b from public.result_notification_batches where id = p_batch;
  if not found or b.organization_id is distinct from public.get_my_org_id() or not public.rw_can_view_org_history(b.organization_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) into v_counts
    from (select status, count(*) as n from public.result_notification_items where batch_id = p_batch group by status) s;
  select coalesce(sum(m.charge_amount), 0) into v_charged
    from public.messages m
   where m.organization_id = b.organization_id and m.idempotency_key like 'rw:' || b.publication_id || ':' || b.kind || ':%' and m.charged_at is not null;
  select coalesce(sum(l.amount), 0) into v_refunded
    from public.wallet_ledger l
   where l.entry_type::text = 'refund'
     and l.message_id in (select m.id from public.messages m
                           where m.organization_id = b.organization_id and m.idempotency_key like 'rw:' || b.publication_id || ':' || b.kind || ':%');
  select coalesce(jsonb_agg(jsonb_build_object('parent_id', i.parent_id, 'phone_last4', right(coalesce(i.phone_e164, ''), 4), 'reason', i.reason, 'attempts', i.attempts)), '[]'::jsonb)
    into v_failed from (select * from public.result_notification_items where batch_id = p_batch and status = 'failed' order by updated_at desc limit 100) i;
  return jsonb_build_object('batch_id', b.id, 'kind', b.kind, 'status', b.status, 'counts', v_counts, 'gaps', b.gaps,
    'estimated_cost_ngn', b.estimated_cost_ngn, 'charged_ngn', v_charged, 'refunded_ngn', v_refunded, 'net_ngn', v_charged - v_refunded, 'failed', v_failed);
end $$;

-- A code held for sending is deleted the moment the provider accepts (or finally rejects) the message.
create or replace function public.rw_outbox_cleanup() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.parent_code_outbox where message_id = new.id;
  return null;
end $$;

drop trigger if exists rw_outbox_cleanup on public.messages;
create trigger rw_outbox_cleanup after update of status on public.messages
  for each row when (new.status::text in ('submitted', 'sent', 'delivered', 'read', 'failed', 'undelivered', 'cancelled') and old.status is distinct from new.status)
  execute function public.rw_outbox_cleanup();

-- ---------------------------------------------------------------- privileges
revoke all on function
  public.parent_new_code(), public.parent_issue_code(uuid, integer, text, uuid), public.parent_verify_login(text, text, text),
  public.parent_request_replacement(text, text), public.rw_notification_body(text, text, text, text, text), public.rw_notification_segments(text),
  public.rw_prepare_batch(uuid, text, uuid), public.rw_sync_batch(uuid), public.rw_dispatch_items(uuid, uuid, numeric, text),
  public.rw_notification_estimate(uuid, text, uuid, numeric, text), public.rw_send_notifications(uuid, text, uuid, numeric, text),
  public.rw_retry_notifications(uuid, uuid, numeric, text), public.rw_outbox_cleanup()
  from public, anon, authenticated;
grant execute on function
  public.parent_new_code(), public.parent_issue_code(uuid, integer, text, uuid), public.parent_verify_login(text, text, text),
  public.parent_request_replacement(text, text), public.rw_notification_body(text, text, text, text, text), public.rw_notification_segments(text),
  public.rw_prepare_batch(uuid, text, uuid), public.rw_sync_batch(uuid), public.rw_dispatch_items(uuid, uuid, numeric, text),
  public.rw_notification_estimate(uuid, text, uuid, numeric, text), public.rw_send_notifications(uuid, text, uuid, numeric, text),
  public.rw_retry_notifications(uuid, uuid, numeric, text)
  to service_role;
revoke all on function public.rw_notification_report(uuid) from public, anon;
grant execute on function public.rw_notification_report(uuid) to authenticated, service_role;

commit;
