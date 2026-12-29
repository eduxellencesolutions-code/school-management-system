import type { SupabaseClient } from '@supabase/supabase-js'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { readCampusCookie } from '@/lib/campus/activeCampus'

export interface CurrentTerm {
  termId: string | null
  termName: string | null
  sessionName: string | null
  status: string | null
  readOnly: boolean
}

const NONE: CurrentTerm = { termId: null, termName: null, sessionName: null, status: null, readOnly: true }

// The term a school (or a solo teacher) is currently working in. Server-side use.
export async function getCurrentTerm(supabase: SupabaseClient): Promise<CurrentTerm> {
  const { user } = await getAuthenticatedUser(supabase as any)
  if (!user) return NONE

  const { data: profile } = await supabase.from('users').select('organization_id, current_term_id').eq('id', user.id).single()
  let termId: string | null = null
  if (profile?.organization_id) {
    const { data: tid, error } = await (supabase as any).rpc('resolve_current_term', { p_campus: await readCampusCookie() })
    if (!error) {
      termId = tid ?? null
    } else {
      const { data: org } = await supabase.from('organizations').select('current_term_id').eq('id', profile.organization_id).single()
      termId = org?.current_term_id ?? null
    }
  } else {
    termId = profile?.current_term_id ?? null
  }
  if (!termId) return NONE

  const { data: term } = await supabase.from('terms').select('name, status, session:academic_sessions(name)').eq('id', termId).single()
  const status = (term as any)?.status ?? null
  const session: any = (term as any)?.session
  return {
    termId,
    termName: (term as any)?.name ?? null,
    sessionName: (Array.isArray(session) ? session[0]?.name : session?.name) ?? null,
    status,
    readOnly: status === 'closed' || status === 'archived',
  }
}
