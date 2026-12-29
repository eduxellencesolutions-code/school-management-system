import type { SupabaseClient } from '@supabase/supabase-js'

function campusCookie(): string | null {
  if (typeof document === 'undefined') return null
  const m = document.cookie.match(/(?:^|; )edx_campus=([^;]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

// Browser-side: the id of the term the signed-in school (or solo teacher) is currently working in.
export async function getCurrentTermIdClient(supabase: SupabaseClient): Promise<string | null> {
  const { data: auth } = await supabase.auth.getUser()
  const userId = auth.user?.id
  if (!userId) return null
  const { data: profile } = await supabase.from('users').select('organization_id, current_term_id').eq('id', userId).single()
  if (profile?.organization_id) {
    const { data: tid, error } = await (supabase as any).rpc('resolve_current_term', { p_campus: campusCookie() })
    if (!error) return tid ?? null
    const { data: org } = await supabase.from('organizations').select('current_term_id').eq('id', profile.organization_id).single()
    return org?.current_term_id ?? null
  }
  return profile?.current_term_id ?? null
}
