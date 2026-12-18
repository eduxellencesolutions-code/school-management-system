import type { SupabaseClient } from '@supabase/supabase-js'

export const SOLO_TERM_PRICE_NGN = 3000
export const SOLO_YEAR_PRICE_NGN = 8000

export async function checkSoloGenerationAccess(
  supabase: SupabaseClient,
  userId: string
): Promise<{ allowed: boolean; message: string }> {
  const { data: p } = await supabase
    .from('users')
    .select('subscription_plan, subscription_status, subscription_expires_at, grace_period_ends_at')
    .eq('id', userId)
    .single()

  const now = Date.now()
  const expires = p?.subscription_expires_at ? new Date(p.subscription_expires_at).getTime() : null
  const graceEnds = p?.grace_period_ends_at ? new Date(p.grace_period_ends_at).getTime() : null
  const paidPlan = p?.subscription_plan === 'solo_teacher_pro'
  const inTerm = p?.subscription_status === 'active' && expires !== null && expires > now
  const inGrace = p?.subscription_status === 'grace_period' && graceEnds !== null && graceEnds > now

  if (paidPlan && (inTerm || inGrace)) return { allowed: true, message: '' }
  return {
    allowed: false,
    message: `Generating result cards and broadsheets requires Solo Teacher Pro: ₦${SOLO_TERM_PRICE_NGN.toLocaleString()} per term or ₦${SOLO_YEAR_PRICE_NGN.toLocaleString()} per year.`,
  }
}