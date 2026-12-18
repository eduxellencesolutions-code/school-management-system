-- Top-up rules. Rolls back; leaves no data.
begin;

do $t$
declare
  v_org uuid; v_b0 numeric; v_b numeric; r jsonb; r2 jsonb; v_ref text; v_ref2 text; v_status text;
begin
  select id into v_org from public.organizations where name = '__SCHOOL_BILLING_TEST__';
  assert v_org is not null, 'test organization missing';
  select coalesce(balance, 0) into v_b0 from public.wallets where organization_id = v_org and currency = 'NGN';
  v_b0 := coalesce(v_b0, 0);

  -- A1: limits
  r := public.create_wallet_topup(v_org, null, 500, 'NGN');
  assert r->>'error' = 'amount_out_of_range', 'A1: below the minimum must be refused';
  r := public.create_wallet_topup(v_org, null, 600000, 'NGN');
  assert r->>'error' = 'amount_out_of_range', 'A1: above the maximum must be refused';
  r := public.create_wallet_topup(v_org, null, 2000, 'USD');
  assert r->>'error' = 'currency_unsupported', 'A1: only naira top-ups are supported';

  -- A2: a matching confirmation credits once
  r := public.create_wallet_topup(v_org, null, 2000, 'NGN');
  assert (r->>'ok')::boolean, 'A2: valid top-up should be created';
  v_ref := r->>'reference';
  r2 := public.confirm_wallet_topup(v_ref, 'paystack', 'gw-1', 2000, 'NGN');
  assert (r2->>'ok')::boolean, 'A2: matching confirmation should succeed: ' || r2::text;
  select balance into v_b from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_b = v_b0 + 2000, 'A2: balance must rise by 2000';

  -- A3: replaying the confirmation does not credit again
  r2 := public.confirm_wallet_topup(v_ref, 'paystack', 'gw-1', 2000, 'NGN');
  assert (r2->>'duplicate')::boolean, 'A3: replay must be a duplicate';
  select balance into v_b from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_b = v_b0 + 2000, 'A3: replay must not credit again';

  -- A4: a mismatched amount is held for review and credits nothing
  r := public.create_wallet_topup(v_org, null, 5000, 'NGN');
  v_ref2 := r->>'reference';
  r2 := public.confirm_wallet_topup(v_ref2, 'paystack', 'gw-2', 1000, 'NGN');
  assert r2->>'error' = 'amount_mismatch', 'A4: wrong amount must be refused';
  select status into v_status from public.wallet_topups where reference = v_ref2;
  assert v_status = 'needs_review', 'A4: mismatch must be flagged for review';
  select balance into v_b from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_b = v_b0 + 2000, 'A4: mismatch must not credit';

  -- A5: unknown reference
  r2 := public.confirm_wallet_topup('WTU-DOESNOTEXIST', 'paystack', 'gw-3', 2000, 'NGN');
  assert r2->>'error' = 'unknown_reference', 'A5: unknown reference must be refused';
end
$t$;

select 'ALL TOP-UP TESTS PASSED' as result;
rollback;
