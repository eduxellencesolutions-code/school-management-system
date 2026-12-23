import type { SupabaseClient } from '@supabase/supabase-js'
import { checkResultGenerationAccess } from '@/lib/billing/resultGate'

export async function checkClassGenerationAccess(supabase: SupabaseClient, orgId: string, groupId: string) {
  const { data: covered } = await supabase.rpc('class_result_access', { p_org: orgId, p_group_id: groupId })
  if (covered === true) return { allowed: true as const }

  const legacy = await checkResultGenerationAccess(supabase, orgId)
  if (legacy.allowed) return { allowed: true as const }

  return {
    allowed: false as const,
    reason: 'payment_required',
    code: 'class_not_covered' as const,
    params: undefined as Record<string, string> | undefined,
    quote: null,
    message:
      'This class has not been unlocked for result generation yet. The school administrator can pay for it, or apply existing school credit, under Reports > Result requests.',
    pay_url: '/reports/requests',
  }
}