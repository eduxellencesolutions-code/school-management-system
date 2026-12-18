-- Money and messaging functions must be server-only, and sensitive tables must have row security on.
do $t$
declare f text; t text;
begin
  foreach f in array array[
    'public.apply_webhook_payment(payment_provider,text,text,text,numeric,text,jsonb)',
    'public.debit_wallet_for_message(uuid,wallet_channel,numeric,text,uuid,text,uuid)',
    'public.message_unit_price_usd(wallet_channel,text,text)',
    'public.queue_message(uuid,uuid,wallet_channel,uuid,text,communication_purpose,text,integer,text,numeric,text)',
    'public.finalize_message(uuid,message_status,text,text,text,jsonb,text,timestamptz)',
    'public.credit_wallet(uuid,numeric,text,text,uuid,text)',
    'public.create_wallet_topup(uuid,uuid,numeric,text)',
    'public.confirm_wallet_topup(text,text,text,numeric,text)',
    'public.apply_addon_payment(uuid,uuid,text,text,numeric,text,text,jsonb)',
    'public._addon_effective(uuid,text)',
    'public._addon_status_at(uuid,text,timestamptz)',
    'public._log_addon_event(uuid,text,text,uuid,jsonb)',
    'public.create_addon_invoice(uuid,text,text,uuid)',
    'public.claim_addon_reminders(integer)',
    'public.mark_addon_reminder(uuid,boolean,text)',
    'public.list_domains_to_monitor()',
    'public.record_domain_health(uuid,boolean,text,boolean,timestamptz,text,integer)',
    'public.claim_queued_messages(integer,boolean)',
    'public.release_message_for_retry(uuid,text,integer)'
  ] loop
    assert not has_function_privilege('anon', f, 'execute'), f || ' must not be executable by anon';
    assert not has_function_privilege('authenticated', f, 'execute'), f || ' must not be executable by signed-in users';
    assert has_function_privilege('service_role', f, 'execute'), f || ' must be executable by the server';
  end loop;

  foreach f in array array['public.admin_addons_overview()','public.admin_addons_summary()','public.admin_domain_health()'] loop
    assert not has_function_privilege('anon', f, 'execute'), f || ' must not be executable by anon';
  end loop;

  foreach t in array array[
    'wallets','wallet_ledger','messages','contacts','contact_consent','contact_suppression',
    'message_delivery_events','message_segments','message_pricing','wallet_topups','addon_catalog','organization_addons','addon_events','addon_reminders','domain_health'
  ] loop
    assert (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass), 'row security is OFF on ' || t;
  end loop;
end
$t$;

select 'ALL SECURITY CHECKS PASSED' as result;
