import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export type SP = Record<string, string | string[] | undefined>

export async function requireOrgUser() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id, role, name').eq('id', user.id).single()
  if (!profile?.organization_id) redirect('/dashboard')
  return { supabase, user, orgId: profile.organization_id as string, role: String(profile.role ?? ''), name: String(profile.name ?? '') }
}

export function pick(sp: SP, k: string): string {
  const v = sp[k]
  return (Array.isArray(v) ? v[0] : v) ?? ''
}

export function isDenied(error: { message: string } | null | undefined): boolean {
  return !!error && /permission|not permitted|not authori/i.test(error.message)
}

export async function orgLists(supabase: unknown) {
  const c = supabase as { from: (t: string) => any }
  const { data: faculties } = await c.from('faculties').select('id, name').eq('is_active', true).order('name')
  const { data: departments } = await c.from('departments').select('id, name, faculty_id').eq('is_active', true).order('name')
  return { faculties: (faculties ?? []) as { id: string; name: string }[], departments: (departments ?? []) as { id: string; name: string; faculty_id: string }[] }
}