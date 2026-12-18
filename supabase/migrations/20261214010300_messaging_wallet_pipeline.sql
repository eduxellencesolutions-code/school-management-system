-- Sending pipeline on the existing wallets / messages / contacts tables.
begin;

alter table public.messages
  add column if not exists body text,
  add column if not exists template_name text,
  add column if not exists purpose public.communication_purpose not null default 'general',
  add column if not exists created_by uuid references public.users(id) on delete set null,
  add column if not exists idempotency_key text,
  add column if not exists charge_amount numeric(14,4),
  add column if not exists charge_currency text,
  add column if not exists fx_rate numeric(18,8);

create unique index if not exists messages_org_idem_uidx
  on public.messages (organization_id, idempotency_key) where idempotency_key is not null;
create unique index if not exists wallet_ledger_wallet_ref_uidx
  on public.wallet_ledger (wallet_id, reference) where reference is not null;

create or replace function public.message_unit_price_usd(p_channel public.wallet_channel, p_country text, p_segment_type text)
returns numeric language sql stable security definer set search_path to 'public','pg_temp' as $$
  select (mp.base_cost_usd + mp.service_fee_usd) * (1 + mp.tax_pct / 100)
  from public.message_pricing mp
  where mp.is_active and mp.channel = p_channel and mp.segment_type = p_segment_type
    and mp.country_code in (p_country, '*') and mp.effective_from <= now()
  order by (mp.country_code = p_country) desc, mp.effective_from desc
  limit 1;
$$;

create or replace function public.queue_message(
  p_org uuid, p_user uuid, p_channel public.wallet_channel, p_contact_id uuid, p_body text,
  p_purpose public.communication_purpose, p_segment_type text, p_segments int,
  p_idempotency_key text, p_usd_to_ngn numeric, p_template_name text default null
) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare
  v_contact public.contacts; v_msg public.messages; v_country text;
  v_unit numeric; v_cost_usd numeric; v_charge numeric; v_consent public.consent_status; v_debit record;
begin
  if p_usd_to_ngn is null or p_usd_to_ngn <= 0 then
    return jsonb_build_object('ok', false, 'error', 'fx_unavailable');
  end if;
  if coalesce(trim(p_body), '') = '' and p_template_name is null then
    return jsonb_build_object('ok', false, 'error', 'empty_message');
  end if;
  if coalesce(p_idempotency_key, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'idempotency_key_required');
  end if;

  select * into v_msg from public.messages where organization_id = p_org and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'message_id', v_msg.id, 'status', v_msg.status);
  end if;

  select * into v_contact from public.contacts where id = p_contact_id and organization_id = p_org and is_active;
  if not found then return jsonb_build_object('ok', false, 'error', 'contact_not_found'); end if;

  if exists (select 1 from public.contact_suppression s where s.contact_id = v_contact.id and s.channel = p_channel) then
    return jsonb_build_object('ok', false, 'error', 'suppressed');
  end if;

  select c.status into v_consent from public.contact_consent c
   where c.contact_id = v_contact.id and c.channel = p_channel and c.purpose = p_purpose
   order by c.created_at desc limit 1;
  if p_purpose in ('marketing', 'general') then
    if v_consent is distinct from 'granted' then
      return jsonb_build_object('ok', false, 'error', 'consent_required');
    end if;
  elsif v_consent in ('denied', 'withdrawn') then
    return jsonb_build_object('ok', false, 'error', 'consent_withdrawn');
  end if;

  v_country := case when v_contact.phone_e164 like '+234%' or v_contact.phone_e164 like '234%' then 'NG' else '*' end;
  v_unit := public.message_unit_price_usd(p_channel, v_country, p_segment_type);
  if v_unit is null or v_unit <= 0 then
    return jsonb_build_object('ok', false, 'error', 'pricing_unavailable');
  end if;
  v_cost_usd := v_unit * greatest(p_segments, 1);
  v_charge := ceil(v_cost_usd * p_usd_to_ngn);

  insert into public.messages (organization_id, contact_id, channel, recipient_e164, status, segments, cost_usd,
                               provider_response, body, template_name, purpose, created_by, idempotency_key,
                               charge_amount, charge_currency, fx_rate)
  values (p_org, v_contact.id, p_channel, v_contact.phone_e164, 'queued', greatest(p_segments, 1), v_cost_usd,
          '{}'::jsonb, p_body, p_template_name, p_purpose, p_user, p_idempotency_key, v_charge, 'NGN', p_usd_to_ngn)
  returning * into v_msg;

  select * into v_debit from public.debit_wallet_for_message(p_org, p_channel, v_charge, 'NGN', v_msg.id, 'debit:' || v_msg.id, p_user);
  if not v_debit.success then
    delete from public.messages where id = v_msg.id;
    return jsonb_build_object('ok', false,
      'error', case when v_debit.error_message = 'insufficient balance' then 'insufficient_balance' else 'wallet_error' end,
      'required_ngn', v_charge, 'balance_ngn', v_debit.new_balance);
  end if;

  update public.messages set charged_at = now() where id = v_msg.id;
  return jsonb_build_object('ok', true, 'duplicate', false, 'message_id', v_msg.id,
                            'recipient_e164', v_contact.phone_e164, 'charge_ngn', v_charge, 'balance_ngn', v_debit.new_balance);
end $$;

create or replace function public.finalize_message(
  p_message_id uuid, p_status public.message_status, p_provider text, p_provider_reference text,
  p_failed_reason text, p_provider_response jsonb, p_event_type text, p_provider_time timestamptz
) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare
  v_msg public.messages; v_wallet public.wallets; v_rank_old int; v_rank_new int; v_refunded boolean := false;
  v_order text[] := array['queued','processing','submitted','sent','delivered','read'];
begin
  select * into v_msg from public.messages where id = p_message_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  insert into public.message_delivery_events (message_id, event_type, payload, provider_time)
  values (p_message_id, coalesce(p_event_type, p_status::text), coalesce(p_provider_response, '{}'::jsonb), p_provider_time);

  if v_msg.status in ('failed', 'cancelled', 'undelivered') then
    return jsonb_build_object('ok', true, 'noop', true, 'status', v_msg.status);
  end if;

  v_rank_old := array_position(v_order, v_msg.status::text);
  v_rank_new := array_position(v_order, p_status::text);
  if v_rank_new is null and v_msg.status in ('delivered', 'read') then
    return jsonb_build_object('ok', true, 'noop', true, 'status', v_msg.status);
  end if;
  if v_rank_new is not null and v_rank_old is not null and v_rank_new <= v_rank_old then
    return jsonb_build_object('ok', true, 'noop', true, 'status', v_msg.status);
  end if;

  update public.messages set
    status = p_status,
    provider = coalesce(p_provider, provider),
    provider_reference = coalesce(p_provider_reference, provider_reference),
    failed_reason = case when p_status in ('failed','undelivered','cancelled') then left(coalesce(p_failed_reason, 'failed'), 300) else failed_reason end,
    provider_response = coalesce(p_provider_response, provider_response),
    sent_at = case when p_status = 'sent' and sent_at is null then coalesce(p_provider_time, now()) else sent_at end,
    delivered_at = case when p_status in ('delivered','read') and delivered_at is null then coalesce(p_provider_time, now()) else delivered_at end
  where id = p_message_id;

  if p_status in ('failed', 'cancelled') and v_msg.charge_amount is not null and v_msg.charged_at is not null then
    select * into v_wallet from public.wallets
     where organization_id = v_msg.organization_id and currency = coalesce(v_msg.charge_currency, 'NGN') for update;
    if found and not exists (select 1 from public.wallet_ledger l where l.wallet_id = v_wallet.id and l.reference = 'refund:' || v_msg.id) then
      update public.wallets set balance = balance + v_msg.charge_amount, updated_at = now() where id = v_wallet.id;
      insert into public.wallet_ledger (wallet_id, organization_id, entry_type, amount, balance_after, currency, reference, message_id, notes)
      values (v_wallet.id, v_msg.organization_id, 'refund', v_msg.charge_amount, v_wallet.balance + v_msg.charge_amount,
              v_wallet.currency, 'refund:' || v_msg.id, v_msg.id, left(coalesce(p_failed_reason, 'not delivered'), 200));
      v_refunded := true;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'status', p_status, 'refunded', v_refunded);
end $$;

create or replace function public.credit_wallet(
  p_organization_id uuid, p_amount numeric, p_currency text, p_reference text,
  p_actor uuid default null, p_note text default null
) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_wallet public.wallets;
begin
  if p_amount is null or p_amount <= 0 or coalesce(p_reference, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  insert into public.wallets (organization_id, currency, sms_provider, whatsapp_provider)
  values (p_organization_id, p_currency, 'termii', 'meta_whatsapp')
  on conflict (organization_id, currency) do nothing;
  select * into v_wallet from public.wallets where organization_id = p_organization_id and currency = p_currency for update;
  if exists (select 1 from public.wallet_ledger l where l.wallet_id = v_wallet.id and l.reference = p_reference) then
    return jsonb_build_object('ok', true, 'duplicate', true, 'balance', v_wallet.balance);
  end if;
  update public.wallets set balance = balance + p_amount, updated_at = now() where id = v_wallet.id;
  insert into public.wallet_ledger (wallet_id, organization_id, entry_type, amount, balance_after, currency, reference, notes, actor_id)
  values (v_wallet.id, p_organization_id, 'purchase', p_amount, v_wallet.balance + p_amount, p_currency, p_reference, p_note, p_actor);
  return jsonb_build_object('ok', true, 'duplicate', false, 'balance', v_wallet.balance + p_amount);
end $$;

revoke all on function public.message_unit_price_usd(public.wallet_channel, text, text) from public, anon, authenticated;
revoke all on function public.queue_message(uuid, uuid, public.wallet_channel, uuid, text, public.communication_purpose, text, int, text, numeric, text) from public, anon, authenticated;
revoke all on function public.finalize_message(uuid, public.message_status, text, text, text, jsonb, text, timestamptz) from public, anon, authenticated;
revoke all on function public.credit_wallet(uuid, numeric, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.message_unit_price_usd(public.wallet_channel, text, text) to service_role;
grant execute on function public.queue_message(uuid, uuid, public.wallet_channel, uuid, text, public.communication_purpose, text, int, text, numeric, text) to service_role;
grant execute on function public.finalize_message(uuid, public.message_status, text, text, text, jsonb, text, timestamptz) to service_role;
grant execute on function public.credit_wallet(uuid, numeric, text, text, uuid, text) to service_role;

do $do$
declare r record;
begin
  for r in select * from (values
    ('wallets','wallets_school_read'), ('wallet_ledger','wallet_ledger_school_read'), ('messages','messages_school_read'),
    ('contacts','contacts_school_read'), ('contact_consent','contact_consent_school_read'),
    ('contact_suppression','contact_suppression_school_read')) v(tbl, pol)
  loop
    execute format('drop policy if exists %I on public.%I', r.pol, r.tbl);
    execute format($f$create policy %I on public.%I for select to authenticated
      using (organization_id = (select u.organization_id from public.users u
             where u.id = auth.uid() and u.role::text in ('proprietor','admin','school_admin','principal')))$f$, r.pol, r.tbl);
  end loop;
end $do$;

commit;
