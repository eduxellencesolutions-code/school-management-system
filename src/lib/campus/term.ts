import type { SupabaseClient } from '@supabase/supabase-js'
import { getActiveCampusId } from './active'

export async function getCampusTermId(supabase: SupabaseClient, campusId: string | null): Promise<string | null> {
  if (!campusId) return null
  const { data } = await supabase.from('campuses').select('current_term_id').eq('id', campusId).maybeSingle()
  return (data?.current_term_id as string | null) ?? null
}

// Campus term when the user is working in a campus that has one; otherwise your existing institution-wide lookup.
export async function resolveTermId(
  supabase: SupabaseClient,
  fallback: () => Promise<string | null>,
  campusId?: string | null,
): Promise<string | null> {
  const campus = campusId === undefined ? await getActiveCampusId(supabase) : campusId
  return (await getCampusTermId(supabase, campus)) ?? (await fallback())
}