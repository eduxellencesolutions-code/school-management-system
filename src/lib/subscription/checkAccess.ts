import { SupabaseClient } from '@supabase/supabase-js'

export interface GateResult {
  allowed: boolean
  code?: 'subscription_expired'
  message?: string
}

export async function requireActiveSubscription(supabase: SupabaseClient, userId: string): Promise<GateResult> {
  const { data: profile } = await supabase
    .from('users').select('organization_id, subscription_status').eq('id', userId).single()

  let status: string | null | undefined
  if (profile?.organization_id) {
    const { data: org } = await supabase
      .from('organizations').select('type, subscription_status').eq('id', profile.organization_id).single()
    // K-12 schools are never blocked from adding or editing data. Payment applies only at result generation.
    if (org?.type === 'school') return { allowed: true }
    status = org?.subscription_status
  } else {
    status = profile?.subscription_status
  }

  if (status === 'expired') {
    return {
      allowed: false,
      code: 'subscription_expired',
      message: 'Your subscription has expired. Renew in Settings → Billing to continue adding or editing data.',
    }
  }
  return { allowed: true }
}