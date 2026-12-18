-- Wallet and messaging behaviour. Runs inside a transaction and rolls back: no data is kept.
-- Run in the SQL editor as the project owner. A failure prints which check broke.
begin;

do $t$
declare
  v_org uuid; v_other uuid; v_contact uuid; v_contact2 uuid;
  v_b0 numeric; v_b numeric; v_before numeric; v_unit numeric; v_expected numeric;
  r jsonb; r2 jsonb; v_msg uuid; v_msg2 uuid; v_n int; v_status text;
begin
  select id into v_org from public.organizations where name = '__SCHOOL_BILLING_TEST__';
  assert v_org is not null, 'test organization __SCHOOL_BILLING_TEST__ missing';
  select id into v_other from public.organizations where id <> v_org order by id limit 1;

  insert into public.contacts (organization_id, contact_type, first_name, phone_e164, source, tags)
  values (v_org, 'guardian', 'Test', '+2348030000001', 'test', '{}') returning id into v_contact;

  select balance into v_b0 from public.wallets where organization_id = v_org and currency = 'NGN';
  v_b0 := coalesce(v_b0, 0);

  -- T1: top-ups are idempotent
  perform public.credit_wallet(v_org, 100, 'NGN', 'test-topup-1');
  r := public.credit_wallet(v_org, 100, 'NGN', 'test-topup-1');
  assert (r->>'duplicate')::boolean, 'T1: repeated top-up reference must not credit twice';
  select balance into v_b from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_b = v_b0 + 100, 'T1: balance must rise by exactly 100';

  -- T2: an academic SMS is charged price x rate, rounded up
  v_unit := public.message_unit_price_usd('sms', 'NG', 'standard');
  assert v_unit is not null and v_unit > 0, 'T2: Nigerian SMS price missing';
  v_expected := ceil(v_unit * 1350);
  r := public.queue_message(v_org, null, 'sms', v_contact, 'Test message', 'academic', 'standard', 1, 'test-key-1', 1350);
  assert (r->>'ok')::boolean, 'T2: academic SMS should queue: ' || r::text;
  assert (r->>'charge_ngn')::numeric = v_expected, 'T2: charge must equal price x rate rounded up';
  v_msg := (r->>'message_id')::uuid;
  select balance into v_b from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_b = v_b0 + 100 - v_expected, 'T2: wallet must drop by the charge';

  -- T3: same key does not charge twice
  select balance into v_before from public.wallets where organization_id = v_org and currency = 'NGN';
  r2 := public.queue_message(v_org, null, 'sms', v_contact, 'Test message', 'academic', 'standard', 1, 'test-key-1', 1350);
  assert (r2->>'duplicate')::boolean, 'T3: repeat key must return the original message';
  select balance into v_b from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_b = v_before, 'T3: repeat key must not debit again';

  -- T4: insufficient balance leaves nothing behind
  r := public.queue_message(v_org, null, 'sms', v_contact, 'x', 'academic', 'standard', 100000, 'test-key-big', 1350);
  assert r->>'error' = 'insufficient_balance', 'T4: oversized send must be refused: ' || r::text;
  select count(*) into v_n from public.messages where idempotency_key = 'test-key-big';
  assert v_n = 0, 'T4: refused send must leave no message row';

  -- T5: promotional messages need granted consent
  r := public.queue_message(v_org, null, 'sms', v_contact, 'Promo', 'marketing', 'standard', 1, 'test-key-m1', 1350);
  assert r->>'error' = 'consent_required', 'T5: marketing without consent must be blocked';
  insert into public.contact_consent (organization_id, contact_id, channel, purpose, status, lawful_basis, source, granted_at)
  values (v_org, v_contact, 'sms', 'marketing', 'granted', 'consent', 'manual_entry', now());
  r := public.queue_message(v_org, null, 'sms', v_contact, 'Promo', 'marketing', 'standard', 1, 'test-key-m2', 1350);
  assert (r->>'ok')::boolean, 'T5: marketing with granted consent should queue: ' || r::text;

  -- T6: suppression always blocks (own contact: suppression rows are append-only)
  insert into public.contacts (organization_id, contact_type, first_name, phone_e164, source, tags)
  values (v_org, 'guardian', 'Suppressed', '+2348030000003', 'test', '{}') returning id into v_contact2;
  insert into public.contact_suppression (organization_id, contact_id, channel, reason, source)
  values (v_org, v_contact2, 'sms', 'test', 'test');
  r := public.queue_message(v_org, null, 'sms', v_contact2, 'Hi', 'academic', 'standard', 1, 'test-key-s', 1350);
  assert r->>'error' = 'suppressed', 'T6: suppressed contact must be blocked';

  -- T7: a failure refunds exactly once
  select balance into v_before from public.wallets where organization_id = v_org and currency = 'NGN';
  r := public.finalize_message(v_msg, 'failed', 'termii', null, 'test failure', '{}'::jsonb, 'failed', null);
  assert (r->>'refunded')::boolean, 'T7: failed message must be refunded';
  select balance into v_b from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_b = v_before + v_expected, 'T7: refund must equal the charge';
  r2 := public.finalize_message(v_msg, 'failed', 'termii', null, 'again', '{}'::jsonb, 'failed', null);
  select balance into v_before from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_before = v_b, 'T7: a second failure event must not refund again';

  -- T8: a late failure cannot undo a delivery
  r := public.queue_message(v_org, null, 'sms', v_contact, 'Second', 'academic', 'standard', 1, 'test-key-2', 1350);
  v_msg2 := (r->>'message_id')::uuid;
  perform public.finalize_message(v_msg2, 'delivered', 'termii', 'ref-1', null, '{}'::jsonb, 'delivered', null);
  select balance into v_before from public.wallets where organization_id = v_org and currency = 'NGN';
  perform public.finalize_message(v_msg2, 'failed', 'termii', null, 'late', '{}'::jsonb, 'failed', null);
  select status::text into v_status from public.messages where id = v_msg2;
  assert v_status = 'delivered', 'T8: delivered message must stay delivered';
  select balance into v_b from public.wallets where organization_id = v_org and currency = 'NGN';
  assert v_b = v_before, 'T8: late failure must not refund';

  -- T9: another school's contact is rejected
  if v_other is not null then
    r := public.queue_message(v_other, null, 'sms', v_contact, 'Hi', 'academic', 'standard', 1, 'test-key-x', 1350);
    assert r->>'error' = 'contact_not_found', 'T9: cross-school contact must be rejected';
  end if;

  -- T10: no exchange rate means no send
  r := public.queue_message(v_org, null, 'sms', v_contact, 'Hi', 'academic', 'standard', 1, 'test-key-fx', 0);
  assert r->>'error' = 'fx_unavailable', 'T10: zero rate must be refused';
end
$t$;

select 'ALL WALLET TESTS PASSED' as result;
rollback;
