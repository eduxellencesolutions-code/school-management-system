'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { Loose } from '@/lib/personal/ctx'

const BASE = '/settings/campuses'
const enc = encodeURIComponent
const val = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

async function call(name: string, args: object) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return (supabase as unknown as Loose).rpc(name, args)
}

function finish(error: { message: string } | null, ok: string) {
  if (error) redirect(`${BASE}?err=${enc(error.message.slice(0, 240))}`)
  revalidatePath(BASE)
  redirect(`${BASE}?ok=${enc(ok)}`)
}

export async function saveCampusAction(f: FormData): Promise<void> {
  const { error } = await call('campus_save', {
    p_id: val(f, 'id') || null,
    p_name: val(f, 'name'),
    p_code: val(f, 'code').toUpperCase(),
    p_city: val(f, 'city'),
    p_country: val(f, 'country'),
    p_address: val(f, 'address'),
    p_phone: val(f, 'phone'),
    p_email: val(f, 'email'),
    p_timezone: val(f, 'timezone'),
    p_is_main: f.get('is_main') === 'on',
  })
  finish(error, 'Campus saved.')
}

export async function setCampusActiveAction(f: FormData): Promise<void> {
  const { error } = await call('campus_set_active', { p_id: val(f, 'id'), p_active: val(f, 'active') === 'true', p_reason: val(f, 'reason') || null })
  finish(error, 'Campus updated.')
}

export async function setCampusModeAction(f: FormData): Promise<void> {
  const mode = val(f, 'mode')
  const { error } = await call('campus_set_mode', { p_mode: mode })
  finish(error, mode === 'multi' ? 'Your institution now operates multiple campuses.' : 'Your institution is back to a single campus.')
}