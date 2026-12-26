'use server'

import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

const BASE = '/settings/school-levels/classes'
const enc = (s: string) => encodeURIComponent(s)

export async function createSuggestedClasses(formData: FormData): Promise<void> {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!profile?.organization_id || (profile.role !== 'admin' && profile.role !== 'school_admin')) redirect('/classes?error=not_authorized')
  const orgId: string = profile.organization_id

  const { data: lv } = await supabase.from('school_levels').select('level_key').eq('organization_id', orgId).eq('is_active', true)
  const active = new Set<string>(((lv ?? []) as any[]).map((r) => String(r.level_key)))
  const arms = String(formData.get('arms') ?? '').split(',').map((s) => s.trim()).filter(Boolean)

  const wanted: { level: string; name: string }[] = []
  for (const p of formData.getAll('pick').map(String)) {
    const [level, idx] = p.split('|')
    if (!active.has(level)) continue
    const name = String(formData.get('n_' + level + '_' + idx) ?? '').trim()
    if (name.length >= 2) wanted.push({ level, name })
  }
  if (wanted.length === 0) redirect(BASE + '?err=' + enc('Tick at least one class to create.'))

  const { data: existing } = await supabase.from('groups').select('name, arm').eq('organization_id', orgId).eq('is_active', true)
  const have = new Set<string>(((existing ?? []) as any[]).map((g) => String(g.name).toLowerCase() + '|' + String(g.arm ?? '').toLowerCase()))

  let created = 0
  let skipped = 0
  let failed: string | null = null
  outer: for (const w of wanted) {
    for (const arm of arms.length ? arms : ['']) {
      const key = w.name.toLowerCase() + '|' + arm.toLowerCase()
      if (have.has(key)) { skipped++; continue }
      const { error } = await supabase.from('groups').insert({
        organization_id: orgId, name: w.name, type: 'class', instructor_id: user.id,
        school_level: w.level, arm: arm || null, is_active: true,
      })
      if (error) { failed = error.message; break outer }
      have.add(key)
      created++
    }
  }
  revalidatePath('/classes')
  if (failed) redirect(BASE + '?err=' + enc('Created ' + created + ' class(es), then stopped: ' + failed))
  redirect('/classes?success=' + enc(created + ' class(es) created' + (skipped ? ', ' + skipped + ' already existed' : '') + '.'))
}