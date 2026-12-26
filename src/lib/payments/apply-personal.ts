import { createClient } from '@supabase/supabase-js'
import type { PersonalCheckoutMetadata } from './types'
import type { ApplyResult } from './dispatch'

export async function applySuccessfulPersonalPayment(
  m: PersonalCheckoutMetadata,
  provider: 'paystack' | 'flutterwave',
  reference: string,
  amount: number,
  currency: string,
  payerCountry?: string
): Promise<ApplyResult> {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data, error } = await admin.rpc('confirm_personal_payment', {
    p_provider: provider,
    p_reference: reference,
    p_user_id: m.accountId,
    p_product: m.product,
    p_period_key: m.periodKey,
    p_amount: amount,
    p_currency: currency,
    p_payer_country: payerCountry ?? null,
  })
  if (error) return { success: false, retryable: true, error: error.message }
  const result = data as { status?: string; reason?: string } | null
  if (result?.status === 'needs_review') {
    return { success: false, needsReview: true, error: 'Your payment was received and is being checked. We will confirm it shortly. Nothing has been lost.' }
  }
  if (result?.status === 'rejected') return { success: false, error: 'This payment was not accepted. Please contact support with your payment reference.' }
  return { success: true }
}