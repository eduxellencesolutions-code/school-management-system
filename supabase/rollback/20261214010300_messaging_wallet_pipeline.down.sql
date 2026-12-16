begin;
drop function if exists public.credit_wallet(uuid, numeric, text, text, uuid, text);
drop function if exists public.finalize_message(uuid, public.message_status, text, text, text, jsonb, text, timestamptz);
drop function if exists public.queue_message(uuid, uuid, public.wallet_channel, uuid, text, public.communication_purpose, text, int, text, numeric, text);
drop function if exists public.message_unit_price_usd(public.wallet_channel, text, text);
drop index if exists public.messages_org_idem_uidx;
drop index if exists public.wallet_ledger_wallet_ref_uidx;
alter table public.messages
  drop column if exists body, drop column if exists template_name, drop column if exists purpose,
  drop column if exists created_by, drop column if exists idempotency_key, drop column if exists charge_amount,
  drop column if exists charge_currency, drop column if exists fx_rate;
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
      using (organization_id = (select users.organization_id from public.users where users.id = auth.uid()))$f$, r.pol, r.tbl);
  end loop;
end $do$;
commit;
