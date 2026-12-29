import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ACTIVE_CAMPUS_COOKIE } from './constants'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function readCampusCookie(): Promise<string | null> {
  try {
    const v = (await cookies()).get(ACTIVE_CAMPUS_COOKIE)?.value ?? null
    return v && UUID.test(v) ? v : null
  } catch {
    return null
  }
}

// The campus the person is working in (null = whole institution / not a multi-campus school).
export async function getActiveCampusId(supabase: SupabaseClient): Promise<string | null> {
  const { data, error } = await (supabase as any).rpc('resolve_active_campus', { p_wanted: await readCampusCookie() })
  return error ? null : (data ?? null)
}

export async function getCampusSwitcherData(supabase: SupabaseClient) {
  const sb = supabase as any
  const [{ data: list }, { data: wide }] = await Promise.all([sb.rpc('my_campuses'), sb.rpc('i_am_org_wide')])
  const activeId = await getActiveCampusId(supabase)
  return {
    campuses: ((list ?? []) as { id: string; name: string; code: string | null }[]),
    canSeeAll: wide === true,
    activeId,
  }
}