import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'

export const ACTIVE_CAMPUS_COOKIE = 'edx_active_campus'

export async function getActiveCampusId(supabase: SupabaseClient): Promise<string | null> {
  const store = await cookies()
  const wanted = store.get(ACTIVE_CAMPUS_COOKIE)?.value || null
  const { data } = await supabase.rpc('resolve_active_campus', { p_wanted: wanted })
  return (data as string | null) ?? null
}