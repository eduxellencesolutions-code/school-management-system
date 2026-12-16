-- Sending queue: one claim per message, delayed retries, three tries then refund, Nigeria held back. Rolls back.
begin;

do $t$
declare
  v_org uuid; v_intl uuid; v_ng uuid; r jsonb; n int; v_msg uuid; v_msg_ng uuid; v_b0 numeric; v_b numeric; v_status text; v_att int;
begin
  select id into v_org from public.organizations where name = '__SCHOOL_BILLING_TEST__';
  assert v_org is not null, 'test organization __SCHOOL_BILLING_TEST__ missing';

  insert into public.message_pricing (channel, country_code, provider, segment_type, base_cost_usd, service_fee_usd, tax_pct)
  select 'sms', '*', 'twilio', 'standard', 0.010000, 0.003000, 0
   where not exists (select 1 from public.message_pricing where channel = 'sms' and country_code = '*' and segment_type = 'standard' and is_active);

  insert into public.contacts (organization_id, contact_type, first_name, phone_e164, source, tags)
    values (v_org, 'guardian', 'Intl', '+14155550100', 'test', '{}') returning id into v_intl;
  insert into public.contacts (organization_id, contact_type, first_name, phone_e164, source, tags)
    values (v_org, 'guardian', 'Nigeria', '+2348030000099', 'test', '{}') returning id into v_ng;

  perform public.credit_wallet(v_org, 1000, 'NGN', 'dispatch-test-credit');
  select balance into v_b0 from public.wallets where organization_id = v_org and currency = 'NGN';

  r := public.queue_message(v_org, null, 'sms', v_intl, 'Hello', 'academic', 'standard', 1, 'dispatch-k1', 1350);
  assert (r->>'ok')::boolean, 'D0: queue failed: ' || r::text;
  v_msg := (r->>'message_id')::uuid;
  r := public.queue_message(v_org, null, 'sms', v_ng, 'Hello', 'academic', 'standard', 1, 'dispatch-k2', 1350);
  assert (r->>'ok')::boolean, 'D0: queue failed: ' || r::text;
  v_msg_ng := (r->>'message_id')::uuid;

  -- D1: claimed once; Nigeria is held back by default
  select count(*) into n from public.claim_queued_messages(1000, true) c where c.r_message_id = v_msg;
  assert n = 1, 'D1: the message is claimed';
  select status::text into v_status from public.messages where id = v_msg;
  assert v_status = 'processing', 'D1: status is processing';
  assert (select status::text from public.messages where id = v_msg_ng) = 'queued', 'D1: a Nigerian number is not claimed by default';
  select count(*) into n from public.claim_queued_messages(1000, true) c where c.r_message_id = v_msg;
  assert n = 0, 'D1: a claimed message cannot be claimed again';

  -- D2: a transient failure is retried later, not at once
  r := public.release_message_for_retry(v_msg, 'timeout', 3600);
  assert (r->>'requeued')::boolean, 'D2: requeued';
  select count(*) into n from public.claim_queued_messages(1000, true) c where c.r_message_id = v_msg;
  assert n = 0, 'D2: not retried before its delay';
  update public.messages set provider_response = provider_response || jsonb_build_object('next_attempt_at', '2000-01-01T00:00:00Z') where id = v_msg;
  select count(*) into n from public.claim_queued_messages(1000, true) c where c.r_message_id = v_msg;
  assert n = 1, 'D2: retried after its delay';
  select (provider_response->>'attempts')::int into v_att from public.messages where id = v_msg;
  assert v_att = 2, 'D2: attempt count is 2';

  -- D3: after the third try it fails and the wallet is refunded
  r := public.release_message_for_retry(v_msg, 'timeout', 0);
  assert (r->>'requeued')::boolean, 'D3: second failure requeues';
  select count(*) into n from public.claim_queued_messages(1000, true) c where c.r_message_id = v_msg;
  assert n = 1, 'D3: third attempt';
  r := public.release_message_for_retry(v_msg, 'timeout', 0);
  select status::text into v_status from public.messages where id = v_msg;
  assert v_status = 'failed', 'D3: failed after three tries';
  assert (r->>'refunded')::boolean, 'D3: refunded';

  -- D4: Nigeria is claimable once a Nigerian route exists
  select count(*) into n from public.claim_queued_messages(1000, false) c where c.r_message_id = v_msg_ng;
  assert n = 1, 'D4: Nigerian message claimed when allowed';

  -- D5: releasing a message that is not processing changes nothing
  r := public.release_message_for_retry(v_msg, 'again', 0);
  assert (r->>'noop')::boolean, 'D5: no effect on a finished message';
end
$t$;

select 'ALL MESSAGE DISPATCH TESTS PASSED' as result;
rollback;
