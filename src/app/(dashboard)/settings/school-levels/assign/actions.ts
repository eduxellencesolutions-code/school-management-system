'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

const BASE = '/settings/school-levels/assign'
const enc = (s: string) => encodeURIComponent(s)

export async function assignClassLevels(formData: FormData): Promise<void> {
  const supabase = await createClient()
  const items: { id: string; level: string }[] = []
  for (const [k, v] of formData.entries()) {
    if (k.startsWith('lvl_') && String(v)) items.push({ id: k.slice(4), level: String(v) })
  }
  if (items.length === 0) redirect(BASE + '?err=' + enc('Choose a level for at least one class.'))
  const { data, error } = await supabase.rpc('assign_class_levels', { p_assignments: items })
  if (error) redirect(BASE + '?err=' + enc(error.message))
  revalidatePath('/classes')
  revalidatePath('/settings/school-levels')
  redirect(BASE + '?ok=' + enc(String(data ?? items.length)))
}