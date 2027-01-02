'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import { parseBands } from '@/lib/personal/bands'
import type { Loose } from '@/lib/personal/ctx'

type Res = { data: any; error: { message: string } | null }

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const n = (f: FormData, k: string): string | null => { const v = s(f, k); return v === '' ? null : v }
const num = (f: FormData, k: string): number | null => { const v = s(f, k); if (v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null }

function backOf(f: FormData): string {
  const b = s(f, 'back')
  return b.startsWith('/my-academics') && !b.startsWith('//') ? b : '/my-academics'
}
function withParam(back: string, k: string, v: string): string {
  const u = new URL(back, 'http://local')
  u.searchParams.delete('ok')
  u.searchParams.delete('err')
  u.searchParams.set(k, v)
  return u.pathname + u.search
}
function fail(f: FormData, message: string): never {
  redirect(withParam(backOf(f), 'err', message.slice(0, 240)))
}
async function client() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return supabase as unknown as Loose
}
async function run(f: FormData, fn: (c: Loose) => Promise<Res>, ok: string | ((d: any) => string) = 'Saved.', to?: (d: any) => string) {
  const back = backOf(f)
  const c = await client()
  const res = await fn(c)
  if (res.error) redirect(withParam(back, 'err', res.error.message.slice(0, 240)))
  revalidatePath('/my-academics', 'layout')
  const message = typeof ok === 'function' ? ok(res.data) : ok
  redirect(withParam(to ? to(res.data) : back, 'ok', message))
}
async function removeFiles(paths: unknown) {
  const list = Array.isArray(paths) ? (paths as string[]).filter(Boolean) : []
  if (list.length === 0) return
  try { await hrServiceClient().storage.from('personal-evidence').remove(list) } catch { /* files are cleaned up best-effort */ }
}

// ---- scales and policy
export async function chooseScaleAction(f: FormData) {
  await run(f, c => c.rpc('personal_student_add_preset_scale', { p_key: s(f, 'key'), p_make_default: true }) as Promise<Res>, 'Done. This is now your default grading scale. You can change it any time.')
}
export async function makeDefaultScaleAction(f: FormData) {
  await run(f, c => c.rpc('personal_student_set_default_scale', { p_id: n(f, 'id') }) as Promise<Res>, 'Your default grading scale was changed.')
}
export async function saveScaleAction(f: FormData) {
  let bands: ReturnType<typeof parseBands>
  try { bands = parseBands(s(f, 'bands')) } catch (e) { fail(f, e instanceof Error ? e.message : 'The grade bands are not valid.') }
  const method = s(f, 'rounding_method')
  const rounding = method && method !== 'none' ? { method, decimals: num(f, 'rounding_decimals') ?? 0 } : null
  await run(f, c => c.rpc('personal_student_save_scale', {
    p_id: n(f, 'id'), p_name: s(f, 'name'), p_kind: s(f, 'kind') || 'custom', p_max_point: num(f, 'max_point'), p_pass_mark: num(f, 'pass_mark'),
    p_bands: bands, p_rounding: rounding, p_make_default: f.get('make_default') === 'on',
  }) as Promise<Res>, d => (d?.cloned ? 'This scale is already used by a generated report, so your changes were saved as a new version.' : 'Grading scale saved.'))
}
export async function setPolicyAction(f: FormData) {
  await run(f, c => c.rpc('personal_student_set_policy', { p_rule: s(f, 'rule') }) as Promise<Res>, 'Saved. Your CGPA now follows this rule.')
}

// ---- semesters
export async function saveTermAction(f: FormData) {
  await run(f, c => c.rpc('personal_student_save_term', {
    p_id: n(f, 'id'), p_session: s(f, 'session'), p_name: s(f, 'name'), p_semester_no: num(f, 'semester_no'), p_level: n(f, 'level'), p_scale_id: n(f, 'scale_id'),
    p_start: n(f, 'start_date'), p_end: n(f, 'end_date'),
  }) as Promise<Res>, 'Semester saved.', d => (f.get('go') === 'semester' && d ? `/my-academics/semesters/${d}` : backOf(f)))
}
export async function deleteTermAction(f: FormData) {
  const c = await client()
  const res = await c.rpc('personal_student_delete_term', { p_id: n(f, 'id') })
  if (res.error) redirect(withParam(backOf(f), 'err', res.error.message.slice(0, 240)))
  await removeFiles(res.data)
  revalidatePath('/my-academics', 'layout')
  redirect(withParam('/my-academics/semesters', 'ok', 'Semester deleted.'))
}

// ---- courses
export async function addCourseAction(f: FormData) {
  await run(f, c => c.rpc('personal_student_save_course', {
    p_id: null, p_term_id: n(f, 'term_id'), p_code: s(f, 'code'), p_title: n(f, 'title'), p_credit_unit: num(f, 'credit_unit'),
    p_mode: s(f, 'mode') || 'score', p_score: num(f, 'score'), p_grade: n(f, 'grade'), p_special: n(f, 'special'),
  }) as Promise<Res>, 'Course added.')
}
export async function deleteCourseAction(f: FormData) {
  const c = await client()
  const res = await c.rpc('personal_student_delete_course', { p_id: n(f, 'id') })
  if (res.error) redirect(withParam(backOf(f), 'err', res.error.message.slice(0, 240)))
  await removeFiles(res.data)
  revalidatePath('/my-academics', 'layout')
  redirect(withParam(backOf(f), 'ok', 'Course removed.'))
}
export async function deleteEvidenceAction(f: FormData) {
  const c = await client()
  const res = await c.rpc('personal_student_delete_evidence', { p_id: n(f, 'id') })
  if (res.error) redirect(withParam(backOf(f), 'err', res.error.message.slice(0, 240)))
  await removeFiles([res.data])
  revalidatePath('/my-academics', 'layout')
  redirect(withParam(backOf(f), 'ok', 'File removed.'))
}

// Called by the autosaving course rows. Returns a result instead of redirecting.
export async function saveCourseRowAction(input: {
  id: string; termId: string; code: string; title: string; credit: string; mode: string; score: string; grade: string; special: string
}): Promise<{ ok: boolean; message?: string }> {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return { ok: false, message: 'Your session expired. Sign in again.' }
  const c = supabase as unknown as Loose
  const credit = Number(input.credit)
  const score = input.score.trim() === '' ? null : Number(input.score)
  if (!Number.isFinite(credit) || credit <= 0) return { ok: false, message: 'Credit units must be a number above zero.' }
  if (score !== null && !Number.isFinite(score)) return { ok: false, message: 'The score must be a number.' }
  const { error } = await c.rpc('personal_student_save_course', {
    p_id: input.id, p_term_id: input.termId, p_code: input.code, p_title: input.title, p_credit_unit: credit,
    p_mode: input.mode, p_score: input.mode === 'score' ? score : null, p_grade: input.mode === 'grade' ? (input.grade || null) : null,
    p_special: input.mode === 'special' ? input.special : null,
  })
  if (error) return { ok: false, message: error.message }
  return { ok: true }
}

// ---- setup guide and reports
export async function generateStudentReportAction(f: FormData) {
  const c = await client()
  const { data, error } = await c.rpc('personal_student_generate_report', { p_term_id: n(f, 'term_id') })
  if (error) redirect(`/my-academics/reports?err=${encodeURIComponent(error.message.slice(0, 240))}`)
  revalidatePath('/my-academics/reports')
  const d = data as { id: string; version_no: number; reused: boolean }
  redirect(`/my-academics/reports/${d.id}?ok=${encodeURIComponent(d.reused ? `No changes since version ${d.version_no}, so that version was opened.` : `Version ${d.version_no} generated.`)}`)
}
