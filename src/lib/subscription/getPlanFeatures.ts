// src/lib/subscription/getPlanFeatures.ts
import { SupabaseClient } from '@supabase/supabase-js'

/**
 * Plan-based feature access, backed by the plan_features table and merged with
 * active feature_overrides for the organization (Founding 500 grants, add-ons,
 * manual grants).
 *
 * K-12 schools (organizations.type = 'school') have no plan limits: they receive the
 * full premium feature list. Separately sold add-ons (K12_ADD_ON_KEYS) are excluded
 * unless a feature_override enables them.
 */
const K12_CORE_TIER = 'premium_school'
// Fill with feature keys that are sold as add-ons (for example custom domain, white-label).
const K12_ADD_ON_KEYS = new Set<string>(['white_label'])

export async function getPlanFeatures(
  supabase: SupabaseClient,
  planKey: string | null | undefined,
  organizationId?: string | null
): Promise<string[]> {
  let isK12School = false
  if (organizationId) {
    const { data: orgRow } = await supabase
      .from('organizations').select('type').eq('id', organizationId).maybeSingle()
    isK12School = orgRow?.type === 'school'
  }

  const tier = isK12School ? K12_CORE_TIER : planKey
  const planFeaturesPromise = tier
    ? supabase.from('plan_features').select('feature_key').eq('plan_tier', tier).eq('is_enabled', true)
    : Promise.resolve({ data: [], error: null })

  const overridesPromise = organizationId
    ? supabase
        .from('feature_overrides')
        .select('feature_key, enabled, expires_at')
        .eq('organization_id', organizationId)
    : Promise.resolve({ data: [], error: null })

  const [{ data: planFeatures, error: planError }, { data: overrides, error: overrideError }] =
    await Promise.all([planFeaturesPromise, overridesPromise])

  const baseKeys = new Set<string>(planError || !planFeatures ? [] : planFeatures.map((r) => r.feature_key))

  if (isK12School) {
    for (const key of K12_ADD_ON_KEYS) baseKeys.delete(key)
    baseKeys.add('k12_all')
  }

  if (!overrideError && overrides) {
    const now = Date.now()
    for (const o of overrides) {
      const stillActive = !o.expires_at || new Date(o.expires_at).getTime() > now
      if (o.enabled && stillActive) {
        baseKeys.add(o.feature_key)
      } else {
        // An override can also explicitly revoke a feature the plan would otherwise grant.
        baseKeys.delete(o.feature_key)
      }
    }
  }

  return Array.from(baseKeys)
}
