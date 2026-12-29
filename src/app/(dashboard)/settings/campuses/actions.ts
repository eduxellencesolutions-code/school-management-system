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

export async function assignClassesAction(f: FormData): Promise<void> {
  const ids = f.getAll('group_id').map(String).filter(Boolean)
  if (ids.length === 0) redirect(`${BASE}?err=${enc('Choose at least one class.')}`)
  const { data, error } = await call('campus_assign_classes', { p_campus: val(f, 'campus_id'), p_group_ids: ids, p_reason: val(f, 'reason') || null })
  const r = (data ?? {}) as { classes?: number; learners?: number }
  finish(error, `Assigned ${r.classes ?? 0} class(es) and ${r.learners ?? 0} student(s).`)
}

export async function setCampusPolicyAction(f: FormData): Promise<void> {
  const { error } = await call('campus_set_policy', { p_key: val(f, 'key'), p_value: val(f, 'value') })
  finish(error, 'Policy updated.')
}

export async function setCampusTermAction(f: FormData): Promise<void> {
  const { error } = await call('campus_set_current_term', { p_campus: val(f, 'campus_id'), p_term: val(f, 'term_id') || null, p_reason: val(f, 'reason') || null })
  finish(error, 'Current term for this campus updated.')
}

function promotionValue(f: FormData): Record<string, number | boolean> {
  const out: Record<string, number | boolean> = {}
  for (const k of ['min_average', 'max_failed_subjects', 'min_attendance']) {
    const raw = val(f, k)
    if (raw !== '' && !Number.isNaN(Number(raw))) out[k] = Number(raw)
  }
  return out
}

export async function requestOverrideAction(f: FormData): Promise<void> {
  const { data, error } = await call('campus_override_request', {
    p_campus: val(f, 'campus_id'), p_key: val(f, 'setting_key'),
    p_value: val(f, 'setting_key') === 'promotion' ? promotionValue(f) : { value: val(f, 'value') },
    p_reason: val(f, 'reason'), p_effective: val(f, 'effective_from') || null,
    p_institutional: val(f, 'original') ? { value: val(f, 'original') } : null,
  })
  finish(error, `Override recorded (${(data as { status?: string } | null)?.status ?? 'saved'}).`)
}

export async function decideOverrideAction(f: FormData): Promise<void> {
  const { error } = await call('campus_override_decide', { p_id: val(f, 'id'), p_approve: val(f, 'approve') === 'true', p_note: val(f, 'note') || null })
  finish(error, 'Decision recorded.')
}

export async function revokeOverrideAction(f: FormData): Promise<void> {
  const { error } = await call('campus_override_revoke', { p_id: val(f, 'id'), p_reason: val(f, 'reason') })
  finish(error, 'Override revoked.')
}

export async function transferStudentAction(f: FormData): Promise<void> {
  const { error } = await call('campus_transfer_student', { p_admission: val(f, 'admission'), p_to_group: val(f, 'to_group'), p_reason: val(f, 'reason') || null })
  finish(error, 'Student transferred.')
}

export async function setCampusOfferingAction(f: FormData): Promise<void> {
  const { error } = await call('campus_set_offering', { p_campus: val(f, 'campus_id'), p_kind: val(f, 'kind'), p_ids: f.getAll('item').map(String).filter(Boolean) })
  finish(error, 'What this campus offers has been updated.')
}
