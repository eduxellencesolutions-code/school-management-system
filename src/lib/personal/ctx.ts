import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export type PersonalKind = 'solo_lecturer' | 'student'
export const PERSONAL_HOME: Record<PersonalKind, string> = { solo_lecturer: '/solo-lecturer', student: '/my-academics' }

export type Loose = {
  from: (t: string) => any
  rpc: (n: string, a?: object) => Promise<{ data: unknown; error: { message: string } | null }>
}

export async function requirePersonal(kind: PersonalKind) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const c = supabase as unknown as Loose
  const { data: row } = await c.from('users').select('name, email, role, billing_country').eq('id', user.id).maybeSingle()
  const role = String(row?.role ?? '')
  if (role !== kind) {
    if (role === 'solo_lecturer' || role === 'student') redirect(PERSONAL_HOME[role as PersonalKind])
    redirect('/dashboard')
  }
  const { data: profile } = await c.from('personal_profiles').select('*').eq('user_id', user.id).maybeSingle()
  if (!row?.billing_country && profile?.country_code) {
    await c.rpc('set_my_billing_country', { p_country: profile.country_code })
  }
  return { c, user, name: String(row?.name ?? ''), email: String(row?.email ?? user.email ?? ''), profile: (profile ?? null) as Record<string, any> | null }
}

export function pickParam(sp: Record<string, string | string[] | undefined>, k: string): string {
  const v = sp[k]
  return (Array.isArray(v) ? v[0] : v) ?? ''
}