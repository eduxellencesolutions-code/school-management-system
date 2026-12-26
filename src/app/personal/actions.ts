'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

const BACKS = ['/solo-lecturer/settings', '/my-academics/settings']
const s = (f: FormData, k: string): string | null => { const v = String(f.get(k) ?? '').trim(); return v === '' ? null : v }

export async function savePersonalProfileAction(f: FormData) {
  const back = BACKS.includes(String(f.get('back'))) ? String(f.get('back')) : '/dashboard'
  const kind = String(f.get('kind'))
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const c = supabase as unknown as { from: (t: string) => any }

  const patch: Record<string, unknown> = {
    institution_name: s(f, 'institution_name'), institution_type: s(f, 'institution_type'),
    faculty: s(f, 'faculty'), department: s(f, 'department'),
  }
  if (kind === 'solo_lecturer') {
    patch.title = s(f, 'title'); patch.designation = s(f, 'designation'); patch.employment_type = s(f, 'employment_type')
  } else {
    patch.programme = s(f, 'programme'); patch.level_of_study = s(f, 'level_of_study')
  }
  const { error } = await c.from('personal_profiles').update(patch).eq('user_id', user.id)
  if (error) redirect(`${back}?err=${encodeURIComponent(error.message.slice(0, 200))}`)
  await c.from('users').update({ phone: s(f, 'phone') }).eq('id', user.id)
  redirect(`${back}?ok=${encodeURIComponent('Saved.')}`)
}