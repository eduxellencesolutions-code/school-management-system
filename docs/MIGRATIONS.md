# Database changes and rollback

## Before you start: take a baseline

Only `001_initial_schema.sql` was kept in this repository. Earlier changes (billing snapshots, disputes, FX,
`org_has_feature`, quote wrappers, founding-500 columns and so on) were applied through the SQL editor and are not
recorded here. Capture the live schema first:

    supabase db dump --schema public -f supabase/migrations/002_baseline_2026-12-14.sql

If the Supabase CLI is not installed, install it, or export the schema from the dashboard. Commit the baseline before
anything else. Never run the baseline on the live database; it records what is already there.

## Order of the files in supabase/migrations

| Order | File | What it does | Rollback |
|---|---|---|---|
| 1 | 20261214010000_lock_money_functions | Server-only access to payment and wallet-debit functions | rollback/...010000...down.sql (re-opens the hole; diagnostic use only) |
| 2 | 20261214010100_founding_token_rules | Founding token eligibility; honours schools that already paid | restore the previous function text from the baseline dump, then run the down file |
| 3 | 20261214010200_message_pricing_ng | NG prices with a N5 target profit; switches off the fallback rows | rollback/...010200...down.sql restores the earlier seed values |
| 4 | 20261214010300_messaging_wallet_pipeline | Message columns, price, queue, finalize, credit functions; admin-only read access | rollback/...010300...down.sql |
| 5 | 20261214010400_contacts_sync | Phone normalisation and contact import from student records | rollback/...010400...down.sql |
| 7 | 20261214010600_sms_cost_actual | SMS price from Termii's NGN 5.90 rate plus N5 profit | rollback/...010600...down.sql |
| 8 | 20261214010700_wallet_topups | Top-up records and server-only create/confirm functions | rollback/...010700...down.sql (not once real top-ups exist) |
| 9 | 20261214010800_dispute_roles | Principals may file and update billing disputes | rollback/...010800...down.sql |
| 10 | 20261214010900_hide_message_costs | Schools read final prices only via a function | rollback/...010900...down.sql |
| 11 | 20261214011000_payment_amount_guard | Refuse null or non-positive gateway amounts in apply_webhook_payment | rollback/...011000...down.sql |
| 12 | 20261214011100_addons | Add-on catalog, entitlements, audit log, add-on payments, billing roles and add-on gating on domain functions | rollback/...011100...down.sql (not after real purchases) |
| 14 | 20261214011300_addon_invoices | create_addon_invoice: locked price and exchange rate | rollback/...011300...down.sql |
| 15 | 20261214011400_addon_reminders | Reminder schedule, claims and retry bookkeeping | rollback/...011400...down.sql |
| 16 | 20261214011500_custom_domain_fallback | Fallback address for a lapsed custom domain | rollback/...011500...down.sql |
| 17 | 20261214011600_domain_health_admin | Domain health records and super-admin add-on and domain views | rollback/...011600...down.sql |
| 18 | 20261214011700_message_dispatch | Safe claiming and retries for the sending queue | rollback/...011700...down.sql |
| 6 | 20261214010500_payment_roles | Principal, proprietor and school admin may start and cancel payments | rollback/...010500...down.sql |

Files 1 and 3 to 6 were already applied by hand from the editor in this project. They are written to be safe to
re-run (`create or replace`, `if not exists`, and patches that skip when already applied), but do not re-run them on
the live database unless a check below fails.

## Checks after every migration

1. `supabase/tests/security_grants.test.sql` : prints ALL SECURITY CHECKS PASSED.
2. `supabase/tests/addons.test.sql` : prints ALL ADD-ON TESTS PASSED (rolls back).
2. `supabase/tests/wallet_topup.test.sql` : prints ALL TOP-UP TESTS PASSED (rolls back).
3. `supabase/tests/messaging_wallet.test.sql` : prints ALL WALLET TESTS PASSED. It rolls back, so it is safe on live data;
   it needs the school named `__SCHOOL_BILLING_TEST__`.
4. `npm run type-check`.

## Rolling back safely

- Roll back in reverse order, one file at a time, and run the checks again after each.
- Never roll back file 4 once real messages or wallet entries exist: dropping the new columns loses message text and
  charge details. Take a dump first.
- The wallet ledger is the financial record. Corrections are made with new entries, never by editing or deleting rows.

## Environment variables (server only, never prefixed NEXT_PUBLIC_)

    SUPABASE_SERVICE_ROLE_KEY
    TERMII_API_KEY, TERMII_BASE_URL, TERMII_SENDER_ID, TERMII_WEBHOOK_SECRET   (SMS, when the account is ready)
    WhatsApp (Meta Cloud API): access token, app secret, phone number id, webhook verify token (when the account is ready)
