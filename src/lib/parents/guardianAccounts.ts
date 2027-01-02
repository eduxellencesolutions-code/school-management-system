import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient, generateAccessCode } from '@/lib/supabase/admin'

const DIAL: Record<string, string> = { NG: '234', GH: '233', KE: '254', ZA: '27' }

// Returns an international number such as +2348012345678, or null when the number cannot be trusted.
export function normalizeGuardianPhone(raw: string | null | undefined, country: string | null | undefined): string | null {
  let d = String(raw ?? '').replace(/[^\d+]/g, '')
  if (!d) return null
  if (d.startsWith('00')) d = '+' + d.slice(2)
  if (!d.startsWith('+')) {
    const dial = DIAL[String(country ?? 'NG').toUpperCase()]
    if (!dial) return null
    if (d.startsWith(dial)) d = '+' + d
    else if (d.startsWith('0')) d = '+' + dial + d.slice(1)
    else return null
  }
  return /^\+\d{10,15}$/.test(d) ? d : null
}

export type EnsureResult = { status: 'created' | 'skipped' | 'failed'; reason?: string; parentId?: string }

// Creates (or finds) the parent for a student's guardian details, links them and sets up the parent login and access code.
// The caller's own session runs the permission-checked link; the admin connection only creates the login identity.
export async function ensureParentForLearner(supabase: SupabaseClient, learnerId: string | null | undefined): Promise<EnsureResult> {
  if (!learnerId) return { status: 'skipped', reason: 'no student' }
  const admin = createAdminClient()

  const { data: l } = await admin
    .from('learners')
    .select('id, organization_id, guardian_name, guardian_phone, is_active')
    .eq('id', learnerId)
    .maybeSingle()
  if (!l || !l.organization_id) return { status: 'skipped', reason: 'student not found or not in a school' }
  if (!l.is_active) return { status: 'skipped', reason: 'student is not active' }
  const name = String(l.guardian_name ?? '').trim()
  if (!name) return { status: 'skipped', reason: 'no guardian name' }

  const { data: org } = await admin.from('organizations').select('billing_country').eq('id', l.organization_id).maybeSingle()
  const phone = normalizeGuardianPhone(l.guardian_phone, org?.billing_country ?? 'NG')
  if (!phone) return { status: 'skipped', reason: 'no valid guardian phone number' }

  const { data: existing } = await admin.from('parent_learner_links').select('parent_id').eq('learner_id', l.id).limit(1)
  if (existing && existing.length > 0) return { status: 'skipped', reason: 'already linked' }

  const { data: hasFeature } = await supabase.rpc('org_has_feature', { p_org_id: l.organization_id, p_feature_key: 'parent_portal' })
  if (!hasFeature) return { status: 'skipped', reason: 'the parent portal is not on this plan' }

  const { data: parentId, error } = await supabase.rpc('link_or_create_parent', {
    p_full_name: name,
    p_email: null,
    p_phone: phone,
    p_learner_id: l.id,
  })
  if (error || !parentId) return { status: 'failed', reason: error?.message ?? 'could not link the parent' }

  const { data: p } = await admin.from('parent_accounts').select('auth_user_id, access_code').eq('id', parentId).single()
  let authUserId: string | null = p?.auth_user_id ?? null
  if (!authUserId) {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: `parent-${parentId}@parents.eduxellence.internal`,
      email_confirm: true,
      user_metadata: { is_parent_account: true, parent_account_id: parentId },
    })
    if (createErr || !created?.user) return { status: 'failed', reason: `login could not be created: ${createErr?.message}`, parentId }
    authUserId = created.user.id
  }
  let code: string | null = p?.access_code ?? null
  for (let i = 0; !code && i < 5; i++) {
    const candidate = generateAccessCode()
    const { data: clash } = await admin.from('parent_accounts').select('id').eq('access_code', candidate).maybeSingle()
    if (!clash) code = candidate
  }
  if (!code) return { status: 'failed', reason: 'could not generate a unique access code', parentId }

  await admin.from('parent_accounts').update({ auth_user_id: authUserId, access_code: code }).eq('id', parentId)
  return { status: 'created', parentId }
}