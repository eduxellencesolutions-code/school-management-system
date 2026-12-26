import type { SupabaseClient } from '@supabase/supabase-js'

export type TertiaryGate = { allowed: boolean; message: string; payUrl: string }

const PAY_URL = '/settings/billing'

export async function checkTertiaryGenerationAccess(
  supabase: SupabaseClient,
  feature: 'report_generate' | 'result_publish' = 'report_generate'
): Promise<TertiaryGate> {
  const { data, error } = await supabase.rpc('my_generation_gate', { p_feature: feature })
  // The database trigger still enforces payment, so a lookup failure must not block by itself.
  if (error || !data || data.applies !== true || data.allowed === true) {
    return { allowed: true, message: '', payUrl: PAY_URL }
  }
  const reason = data.reason as string | null
  let message = 'Your institution needs an active plan to generate results. Choose a plan and pay in Settings > Plan & payment. You can still set up, enter scores and enrol students.'
  if (reason === 'never_paid') {
    message = 'Your institution has not yet activated a paid plan. Pay to generate results. You can still set up, enter scores and enrol students.'
  } else if (reason === 'expired') {
    message = 'Your institution\u2019s subscription has expired. Renew to generate results. Your data is safe and can still be viewed and exported.'
  } else if (reason === 'suspended') {
    message = 'This account is suspended. Please contact support.'
  }
  return { allowed: false, message, payUrl: PAY_URL }
}
