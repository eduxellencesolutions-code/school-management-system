import type { SupabaseClient } from '@supabase/supabase-js'

export const SOLO_TERM_PRICE_NGN = 3000
export const SOLO_YEAR_PRICE_NGN = 8000

async function soloPriceMessage(supabase: SupabaseClient): Promise<string> {
  let term = SOLO_TERM_PRICE_NGN
  let year = SOLO_YEAR_PRICE_NGN
  let symbol = '\u20a6'
  try {
    const { data: opts } = await supabase.rpc('get_solo_plan_options')
    const t = Number(opts?.termly?.charge)
    const y = Number(opts?.annual?.charge)
    if (Number.isFinite(t) && t > 0 && Number.isFinite(y) && y > 0) {
      term = t
      year = y
      symbol = opts?.currency === 'USD' ? '$' : '\u20a6'
    }
  } catch {
    // fall back to the default prices above
  }
  return `Generating result cards and broadsheets requires Solo Teacher Pro: ${symbol}${term.toLocaleString()} per term or ${symbol}${year.toLocaleString()} per year.`
}

export async function checkSoloGenerationAccess(
  supabase: SupabaseClient,
  userId: string,
  termId?: string | null
): Promise<{ allowed: boolean; message: string }> {
  const { data: st, error } = await supabase.rpc('solo_generation_status', { p_term: termId || null })
  if (error || !st) return legacyCheckSoloGenerationAccess(supabase, userId)
  if (st.allowed) return { allowed: true, message: '' }
  const active = Number(st.active ?? 0)
  if (st.reason === 'needs_seats') {
    const missing = Number(st.seats_missing ?? 0)
    return {
      allowed: false,
      message: `You have ${active} active students. Your plan covers up to ${st.cap} for each term. Buy ${missing} extra student seat${missing === 1 ? '' : 's'} for this term to generate results.`,
    }
  }
  const base = await soloPriceMessage(supabase)
  return { allowed: false, message: `You have ${active} active students. Free accounts can generate results for up to ${st.free_limit} students. ${base}` }
}

async function legacyCheckSoloGenerationAccess(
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
  return { allowed: false, message: await soloPriceMessage(supabase) }
}
