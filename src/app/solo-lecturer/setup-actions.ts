'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { Loose } from '@/lib/personal/ctx'

type Res = { data: any; error: { message: string } | null }
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const n = (f: FormData, k: string): string | null => { const v = s(f, k); return v === '' ? null : v }
const num = (f: FormData, k: string): number | null => { const v = s(f, k); if (v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null }
const BACK = '/solo-lecturer/setup'

async function run(f: FormData, fn: (c: Loose) => Promise<Res>, ok: string) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const res = await fn(supabase as unknown as Loose)
  if (res.error) redirect(`${BACK}?err=${encodeURIComponent(res.error.message.slice(0, 240))}`)
  revalidatePath('/solo-lecturer', 'layout')
  redirect(`${BACK}?ok=${encodeURIComponent(ok)}`)
}

export async function chooseScaleAction(f: FormData) {
  await run(f, c => c.rpc('personal_add_preset_scale', { p_key: s(f, 'key'), p_make_default: true }) as Promise<Res>, 'Done. This is now your grading scale. You can change it any time under Grading rules.')
}
export async function makeDefaultScaleAction(f: FormData) {
  await run(f, c => c.rpc('personal_set_default_scale', { p_id: n(f, 'id') }) as Promise<Res>, 'Your default grading scale was changed.')
}
export async function setupTermAction(f: FormData) {
  await run(f, c => c.rpc('personal_setup_term', {
    p_session_name: s(f, 'session_name'), p_expected: num(f, 'expected'), p_term_name: s(f, 'term_name'), p_semester_no: num(f, 'semester_no'),
    p_start: n(f, 'term_start'), p_end: n(f, 'term_end'), p_scale_id: null,
  }) as Promise<Res>, 'Your session and term are ready.')
}

const PATTERNS: Record<string, { name: string; max_score: number; weight: number }[]> = {
  '30_70': [{ name: 'CA', max_score: 30, weight: 30 }, { name: 'Exam', max_score: 70, weight: 70 }],
  '40_60': [{ name: 'CA', max_score: 40, weight: 40 }, { name: 'Exam', max_score: 60, weight: 60 }],
  '100': [{ name: 'Total', max_score: 100, weight: 100 }],
  none: [],
}

export async function setupCourseAction(f: FormData) {
  const comps = PATTERNS[s(f, 'pattern')] ?? []
  await run(f, async c => {
    const a = await c.rpc('personal_save_course', {
      p_id: null, p_term_id: n(f, 'term_id'), p_code: s(f, 'code'), p_title: s(f, 'title'), p_credit_unit: num(f, 'credit_unit'),
      p_level: n(f, 'level'), p_programme: null, p_scale_id: null,
    })
    if (a.error) return a as Res
    if (comps.length > 0) {
      const b = await c.rpc('personal_set_components', { p_course_id: a.data, p_components: comps })
      if (b.error) return b as Res
    }
    return { data: a.data, error: null }
  }, 'Your first course is ready.')
}
