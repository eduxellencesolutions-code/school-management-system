import type { SupabaseClient } from '@supabase/supabase-js'
import { computeSubscriptionQuote, hasActiveResultAccess } from '@/lib/billing/engine'

export async function checkResultGenerationAccess(supabase: SupabaseClient, orgId: string) {
  const { data: org } = await supabase
    .from('organizations')
    .select('type, subscription_plan, subscription_status, subscription_expires_at, grace_period_ends_at')
    .eq('id', orgId)
    .single()

  // Only K-12 schools use the per-student gate. Tertiary and centres keep their own rules.
  if (org?.type !== 'school') return { allowed: true as const }

  // Existing paid plans keep working until they expire. Free and Founding 500 are not grandfathered.
  const nowMs = Date.now()
  const legacyPaid =
    !!org.subscription_plan &&
    !['free', 'founding_500'].includes(org.subscription_plan) &&
    (
      ((org.subscription_status === 'active' || org.subscription_status === 'trial') &&
        (!org.subscription_expires_at || new Date(org.subscription_expires_at).getTime() > nowMs)) ||
      (org.subscription_status === 'grace_period' &&
        (!org.grace_period_ends_at || new Date(org.grace_period_ends_at).getTime() > nowMs))
    )
  if (legacyPaid) return { allowed: true as const }

  if (await hasActiveResultAccess(orgId)) return { allowed: true as const }

  let quote: any = null
  try {
    quote = await computeSubscriptionQuote(orgId, 'termly')
  } catch (e) {
    console.error('[billing gate] quote failed:', e)
  }

  return {
    allowed: false as const,
    reason: 'payment_required',
    quote,
    message: quote
      ? `To generate results for ${quote.active_student_count} active students this term, please pay ${quote.local_currency === 'NGN' ? '₦' : quote.local_currency + ' '}${Number(quote.local_amount).toLocaleString()}.`
      : 'Payment is required to generate results, but pricing is temporarily unavailable. Please try again shortly.',
    pay_url: '/settings/billing/upgrade',
  }
}
