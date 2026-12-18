-- Wallet top-ups: a pending record is created before checkout; credit is applied only when the gateway
-- confirmation matches the recorded amount and currency. Server-only functions.
begin;

create table if not exists public.wallet_topups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  reference text not null unique,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null,
  status text not null default 'pending' check (status in ('pending','paid','failed','needs_review')),
  gateway text,
  gateway_reference text,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  review_note text
);
create index if not exists wallet_topups_org_idx on public.wallet_topups (organization_id, created_at desc);

alter table public.wallet_topups enable row level security;
revoke all on public.wallet_topups from anon, authenticated;
grant select on public.wallet_topups to authenticated;

drop policy if exists wallet_topups_school_read on public.wallet_topups;
create policy wallet_topups_school_read on public.wallet_topups for select to authenticated
  using (organization_id = (select u.organization_id from public.users u
         where u.id = auth.uid() and u.role::text in ('proprietor','admin','school_admin','principal')));

create or replace function public.create_wallet_topup(p_org uuid, p_user uuid, p_amount numeric, p_currency text default 'NGN')
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_ref text; v_id uuid;
begin
  if p_currency is distinct from 'NGN' then
    return jsonb_build_object('ok', false, 'error', 'currency_unsupported');
  end if;
  if p_amount is null or p_amount < 1000 or p_amount > 500000 then
    return jsonb_build_object('ok', false, 'error', 'amount_out_of_range', 'min', 1000, 'max', 500000);
  end if;
  v_ref := 'WTU-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));
  insert into public.wallet_topups (organization_id, reference, amount, currency, created_by)
  values (p_org, v_ref, round(p_amount, 2), p_currency, p_user)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'topup_id', v_id, 'reference', v_ref, 'amount', round(p_amount, 2), 'currency', p_currency);
end $$;

create or replace function public.confirm_wallet_topup(
  p_reference text, p_gateway text, p_gateway_ref text, p_amount numeric, p_currency text
) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_t public.wallet_topups; v_res jsonb;
begin
  select * into v_t from public.wallet_topups where reference = p_reference for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_reference'); end if;
  if v_t.status = 'paid' then return jsonb_build_object('ok', true, 'duplicate', true); end if;

  if v_t.amount <> p_amount or upper(v_t.currency) <> upper(coalesce(p_currency, '')) then
    update public.wallet_topups
       set status = 'needs_review', gateway = p_gateway, gateway_reference = p_gateway_ref,
           review_note = left(format('Gateway reported %s %s; expected %s %s', p_amount, p_currency, v_t.amount, v_t.currency), 300)
     where id = v_t.id;
    return jsonb_build_object('ok', false, 'error', 'amount_mismatch');
  end if;

  v_res := public.credit_wallet(v_t.organization_id, v_t.amount, v_t.currency, 'topup:' || v_t.id, v_t.created_by, 'Top-up via ' || coalesce(p_gateway, 'gateway'));
  update public.wallet_topups
     set status = 'paid', paid_at = now(), gateway = p_gateway, gateway_reference = p_gateway_ref
   where id = v_t.id;
  return jsonb_build_object('ok', true, 'duplicate', false, 'balance', v_res->'balance');
end $$;

revoke all on function public.create_wallet_topup(uuid, uuid, numeric, text) from public, anon, authenticated;
revoke all on function public.confirm_wallet_topup(text, text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.create_wallet_topup(uuid, uuid, numeric, text) to service_role;
grant execute on function public.confirm_wallet_topup(text, text, text, numeric, text) to service_role;

commit;
