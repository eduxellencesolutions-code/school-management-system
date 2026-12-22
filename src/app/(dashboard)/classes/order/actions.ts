'use server'

import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { sortClasses } from '@/lib/classes/order'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

const BASE = '/classes/order'
const enc = (s: string) => encodeURIComponent(s)

async function adminOrg(supabase: any): Promise<string> {
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: p } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!p?.organization_id || (p.role !== 'admin' && p.role !== 'school_admin')) redirect('/classes?error=not_authorized')
  return p.organization_id as string
}

export async function moveClass(formData: FormData): Promise<void> {
  const supabase = await createClient()
  const orgId = await adminOrg(supabase)
  const id = String(formData.get('id') ?? '')
  const dir = String(formData.get('dir') ?? '')
  const { data } = await supabase.from('groups').select('id, name, arm, school_level, sort_order').eq('organization_id', orgId).eq('is_active', true).eq('type', 'class')
  const list = sortClasses((data ?? []) as any[])
  const i = list.findIndex((g: any) => g.id === id)
  const j = dir === 'up' ? i - 1 : i + 1
  if (i < 0 || j < 0 || j >= list.length) redirect(BASE)
  const tmp = list[i]; list[i] = list[j]; list[j] = tmp
  const { error } = await supabase.rpc('set_class_order', { p_ids: list.map((g: any) => g.id) })
  if (error) redirect(BASE + '?err=' + enc(error.message))
  revalidatePath('/classes')
  revalidatePath(BASE)
  redirect(BASE)
}

export async function resetClassOrder(): Promise<void> {
  const supabase = await createClient()
  await adminOrg(supabase)
  const { error } = await supabase.rpc('reset_class_order')
  if (error) redirect(BASE + '?err=' + enc(error.message))
  revalidatePath('/classes')
  revalidatePath(BASE)
  redirect(BASE + '?ok=1')
}