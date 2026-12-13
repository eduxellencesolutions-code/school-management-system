// src/lib/billing/engine.ts
// Thin typed wrapper over the SQL functions installed in 002d_functions.sql
// All business logic lives in the database. This file just calls RPCs.

import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { ensureFreshFx } from './fx'

// =========================================================
// Types (mirror the SQL function return signatures)
// =========================================================

export type MarketTier = 'standard_african' | 'economy_rural' | 'international'
export type BillingCycle = 'termly' | 'annual'

export interface ActiveStudentsResult {
  total_billable: number
  billable_ids: string[]
  excluded_breakdown: Record<string, number>
}

export interface SubscriptionQuote {
  active_student_count: number
  market_tier: MarketTier
  rate_usd: number
  minimum_usd: number
  subtotal_usd: number
  annual_discount_pct: number
  discount_usd: number
  total_usd: number
  billing_cycle: BillingCycle
  fx_rate: number | null
  fx_source: string | null
  fx_source_timestamp: string | null
  fx_retrieved_at: string | null
  fx_adjustment_pct: number
  local_currency: string
  local_amount: number | null
}

export interface BillingSnapshotResult {
  snapshot_id: string
  invoice_id: string
  invoice_number: string
  total_usd: number
  local_amount: number
  local_currency: string
  validity_until: string
}

export interface GatewayChoice {
  gateway: 'paystack' | 'flutterwave' | 'polar'
  metadata: Record<string, unknown>
}

export interface WebhookApplyResult {
  already_processed: boolean
  invoice_id: string | null
  new_status: string
}

export interface WalletDebitResult {
  success: boolean
  new_balance: number
  ledger_id: string | null
  error_message: string | null
}

// =========================================================
// Client factory
// Server-side only. Never import this in a client component.
// =========================================================

function getServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Missing Supabase env vars: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY')
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

function getUserClient(accessToken: string): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    throw new Error('Missing Supabase env vars: NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY')
  }
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// =========================================================
// Billing operations
// =========================================================

/**
 * Get the authoritative list of billable active students for an org.
 * Returns count, IDs, and full exclusion breakdown.
 */
export async function getBillableActiveStudents(
  organizationId: string,
  sessionId: string | null = null,
  termId: string | null = null,
): Promise<ActiveStudentsResult> {
  const supabase = getServiceClient()
  const { data, error } = await supabase.rpc('get_billable_active_students', {
    p_organization_id: organizationId,
    p_session_id: sessionId,
    p_term_id: termId,
  })
  if (error) throw new Error(`get_billable_active_students failed: ${error.message}`)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) throw new Error('get_billable_active_students returned empty result')
  return row as ActiveStudentsResult
}

/**
 * Get the latest FX rate for a currency pair.
 */
export async function getLatestFxRate(
  baseCurrency: string,
  quoteCurrency: string,
  maxAgeMinutes: number = 120,
): Promise<{
  rate: number
  source: string
  source_timestamp: string | null
  retrieved_at: string
  is_stale: boolean
} | null> {
  const supabase = getServiceClient()
  const { data, error } = await supabase.rpc('get_latest_fx_rate', {
    p_base_currency: baseCurrency,
    p_quote_currency: quoteCurrency,
    p_max_age_minutes: maxAgeMinutes,
  })
  if (error) throw new Error(`get_latest_fx_rate failed: ${error.message}`)
  const row = Array.isArray(data) ? data[0] : data
  return row ?? null
}

/**
 * Compute a subscription quote. This is the single source of pricing truth.
 */
export async function computeSubscriptionQuote(
  organizationId: string,
  billingCycle: BillingCycle = 'termly',
): Promise<SubscriptionQuote> {
  await ensureFreshFx(organizationId).catch((e) => console.error('[fx] refresh failed:', e))
  const supabase = getServiceClient()
  const { data, error } = await supabase.rpc('compute_subscription_quote', {
    p_organization_id: organizationId,
    p_billing_cycle: billingCycle,
  })
  if (error) throw new Error(`compute_subscription_quote failed: ${error.message}`)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) throw new Error('compute_subscription_quote returned empty result')
  return row as SubscriptionQuote
}

/**
 * Create a billing snapshot + invoice atomically.
 * Returns the invoice and snapshot IDs.
 */
export async function createBillingSnapshot(
  organizationId: string,
  billingCycle: BillingCycle,
  createdByUserId: string,
): Promise<BillingSnapshotResult> {
  await ensureFreshFx(organizationId).catch((e) => console.error('[fx] refresh failed:', e))
  const supabase = getServiceClient()
  const { data, error } = await supabase.rpc('create_billing_snapshot', {
    p_organization_id: organizationId,
    p_billing_cycle: billingCycle,
    p_created_by: createdByUserId,
  })
  if (error) throw new Error(`create_billing_snapshot failed: ${error.message}`)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) throw new Error('create_billing_snapshot returned empty result')
  return row as BillingSnapshotResult
}

/**
 * Choose the best gateway for a given country/currency/method.
 */
export async function chooseGateway(
  countryCode: string,
  currency: string,
  paymentMethod: string = 'card',
): Promise<GatewayChoice | null> {
  const supabase = getServiceClient()
  const { data, error } = await supabase.rpc('choose_gateway', {
    p_country_code: countryCode,
    p_currency: currency,
    p_payment_method: paymentMethod,
  })
  if (error) throw new Error(`choose_gateway failed: ${error.message}`)
  const row = Array.isArray(data) ? data[0] : data
  return row ?? null
}

/**
 * Apply a payment webhook idempotently.
 * Call this from every webhook route (Paystack, Flutterwave, Polar).
 */
export async function applyWebhookPayment(input: {
  gateway: 'paystack' | 'flutterwave' | 'polar'
  eventId: string
  eventType: string
  gatewayReference: string
  amount: number
  currency: string
  payload: Record<string, unknown>
}): Promise<WebhookApplyResult> {
  const supabase = getServiceClient()
  const { data, error } = await supabase.rpc('apply_webhook_payment', {
    p_gateway: input.gateway,
    p_event_id: input.eventId,
    p_event_type: input.eventType,
    p_gateway_ref: input.gatewayReference,
    p_amount: input.amount,
    p_currency: input.currency,
    p_payload: input.payload,
  })
  if (error) throw new Error(`apply_webhook_payment failed: ${error.message}`)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) throw new Error('apply_webhook_payment returned empty result')
  return row as WebhookApplyResult
}

/**
 * Debit a wallet for a message. Atomic, prevents negative balance.
 */
export async function debitWalletForMessage(input: {
  organizationId: string
  channel: 'sms' | 'whatsapp'
  amount: number
  currency: string
  messageId?: string
  reference?: string
  actorId?: string
}): Promise<WalletDebitResult> {
  const supabase = getServiceClient()
  const { data, error } = await supabase.rpc('debit_wallet_for_message', {
    p_organization_id: input.organizationId,
    p_channel: input.channel,
    p_amount: input.amount,
    p_currency: input.currency,
    p_message_id: input.messageId ?? null,
    p_reference: input.reference ?? null,
    p_actor_id: input.actorId ?? null,
  })
  if (error) throw new Error(`debit_wallet_for_message failed: ${error.message}`)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) throw new Error('debit_wallet_for_message returned empty result')
  return row as WalletDebitResult
}

export async function hasActiveResultAccess(organizationId: string): Promise<boolean> {
  const supabase = getServiceClient()
  const { data } = await supabase
    .from('subscription_invoices')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('billing_status', 'paid')
    .gt('access_until', new Date().toISOString())
    .limit(1)
  if (data && data.length > 0) return true

  // Schools that already paid the \u20a62,000 under the earlier Founding 500 activation flow.
  const { data: promo } = await supabase
    .from('founding500_enrollments')
    .select('promo_expires_at')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .not('promo_expires_at', 'is', null)
    .limit(1)
  const expires = promo?.[0]?.promo_expires_at
  if (!expires) return false
  const { data: cfg } = await supabase.from('pricing_config').select('value').eq('key', 'result_grace_days').maybeSingle()
  const graceDays = Number(cfg?.value ?? 30)
  return new Date(expires).getTime() + graceDays * 86400000 > Date.now()
}

export async function isFoundingTokenEligible(organizationId: string): Promise<boolean> {
  const supabase = getServiceClient()
  const { data } = await supabase.rpc('is_founding_token_eligible', { p_organization_id: organizationId })
  return data === true
}
