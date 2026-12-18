-- Missing or non-positive amounts are refused and never recorded as payments. Rolls back.
begin;

do $t$
declare r record;
begin
  select * into r from public.apply_webhook_payment(
    p_gateway => 'polar', p_event_id => 'guard-test-null', p_event_type => 'order.paid',
    p_gateway_ref => 'guard-ref-null', p_amount => null, p_currency => 'USD', p_payload => '{}'::jsonb);
  assert r::text like '%invalid_amount%', 'G1: a null amount must be refused, got ' || r::text;

  select * into r from public.apply_webhook_payment(
    p_gateway => 'polar', p_event_id => 'guard-test-zero', p_event_type => 'order.paid',
    p_gateway_ref => 'guard-ref-zero', p_amount => 0, p_currency => 'USD', p_payload => '{}'::jsonb);
  assert r::text like '%invalid_amount%', 'G2: a zero amount must be refused, got ' || r::text;

  assert not exists (select 1 from public.payment_webhooks where event_id in ('guard-test-null','guard-test-zero')),
    'G3: refused events must not be recorded as processed webhooks';
end
$t$;

select 'ALL PAYMENT GUARD TESTS PASSED' as result;
rollback;
