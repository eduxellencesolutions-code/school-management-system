'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { parseCsv, field } from '@/lib/personal/csv'
import type { Loose } from '@/lib/personal/ctx'

type Res = { data: any; error: { message: string } | null }

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const n = (f: FormData, k: string): string | null => { const v = s(f, k); return v === '' ? null : v }
const num = (f: FormData, k: string): number | null => { const v = s(f, k); if (v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null }

function backOf(f: FormData): string {
  const b = s(f, 'back')
  return b.startsWith('/solo-lecturer') && !b.startsWith('//') ? b : '/solo-lecturer'
}
function withParam(back: string, k: string, v: string): string {
  const u = new URL(back, 'http://local')
  u.searchParams.delete('ok')
  u.searchParams.delete('err')
  u.searchParams.set(k, v)
  return u.pathname + u.search
}

async function run(f: FormData, fn: (c: Loose) => Promise<Res>, ok: string | ((d: any) => string) = 'Saved.') {
  const back = backOf(f)
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const res = await fn(supabase as unknown as Loose)
  if (res.error) redirect(withParam(back, 'err', res.error.message.slice(0, 240)))
  revalidatePath('/solo-lecturer', 'layout')
  redirect(withParam(back, 'ok', typeof ok === 'function' ? ok(res.data) : ok))
}

function fail(f: FormData, message: string): never {
  redirect(withParam(backOf(f), 'err', message.slice(0, 240)))
}

async function readText(f: FormData): Promise<string> {
  const file = f.get('file')
  if (file instanceof File && file.size > 0) return await file.text()
  return String(f.get('text') ?? '')
}

function parseBands(text: string) {
  const out: { letter: string; min: number; max: number; points: number; outcome: string; remark: string | null }[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const parts = (line.includes('|') ? line.split('|') : line.split(',')).map(x => x.trim())
    if (parts.length < 4) throw new Error(`Each band needs: letter, minimum, maximum, grade points. Problem line: "${line}"`)
    const [letter, min, max, points, outcome, ...rest] = parts
    const mn = Number(min), mx = Number(max), pt = Number(points)
    if (!letter || [mn, mx, pt].some(x => !Number.isFinite(x))) throw new Error(`Minimum, maximum and grade points must be numbers. Problem line: "${line}"`)
    out.push({ letter, min: mn, max: mx, points: pt, outcome: outcome || (pt > 0 ? 'pass' : 'fail'), remark: rest.join(', ') || null })
  }
  if (out.length === 0) throw new Error('Add at least one grade band.')
  return out
}

// ---- grading scales -------------------------------------------------------------------------------------------------
export async function seedScalesAction(f: FormData) {
  await run(f, c => c.rpc('personal_seed_scales') as Promise<Res>, d => (d?.created ? `${d.created} preset scale(s) added.` : 'The preset scales are already there.'))
}
export async function saveScaleAction(f: FormData) {
  let bands: ReturnType<typeof parseBands>
  try { bands = parseBands(s(f, 'bands')) } catch (e) { fail(f, e instanceof Error ? e.message : 'The grade bands are not valid.') }
  const method = s(f, 'rounding_method')
  const rounding = method && method !== 'none' ? { method, decimals: num(f, 'rounding_decimals') ?? 0 } : null
  await run(f, c => c.rpc('personal_save_scale', {
    p_id: n(f, 'id'), p_name: s(f, 'name'), p_kind: s(f, 'kind') || 'custom', p_max_point: num(f, 'max_point'), p_pass_mark: num(f, 'pass_mark'),
    p_bands: bands, p_rounding: rounding, p_make_default: f.get('make_default') === 'on',
  }) as Promise<Res>, d => (d?.cloned ? 'This scale was already used by a finalised course, so your changes were saved as a new version.' : 'Grading scale saved.'))
}

// ---- sessions, terms, courses -------------------------------------------------------------------------------------------
export async function createSessionAction(f: FormData) {
  await run(f, c => c.rpc('personal_create_session', { p_name: s(f, 'name'), p_start: n(f, 'start'), p_end: n(f, 'end'), p_expected: num(f, 'expected') }) as Promise<Res>, 'Session created.')
}
export async function createTermAction(f: FormData) {
  await run(f, c => c.rpc('personal_create_term', {
    p_session_id: n(f, 'session_id'), p_name: s(f, 'name'), p_semester_no: num(f, 'semester_no'), p_scale_id: n(f, 'scale_id'),
    p_start: n(f, 'term_start'), p_end: n(f, 'term_end'),
  }) as Promise<Res>, 'Term created.')
}
export async function setTermDatesAction(f: FormData) {
  await run(f, c => c.rpc('personal_set_term_dates', { p_term_id: n(f, 'term_id'), p_start: n(f, 'term_start'), p_end: n(f, 'term_end'), p_reason: n(f, 'reason') }) as Promise<Res>, 'Semester dates saved.')
}
export async function setSessionExpectedAction(f: FormData) {
  await run(f, c => c.rpc('personal_set_session_expected', { p_session_id: n(f, 'session_id'), p_expected: num(f, 'expected') }) as Promise<Res>, 'Saved.')
}
export async function saveCourseAction(f: FormData) {
  await run(f, c => c.rpc('personal_save_course', {
    p_id: n(f, 'id'), p_term_id: n(f, 'term_id'), p_code: s(f, 'code'), p_title: s(f, 'title'), p_credit_unit: num(f, 'credit_unit'),
    p_level: n(f, 'level'), p_programme: n(f, 'programme'), p_scale_id: n(f, 'scale_id'),
  }) as Promise<Res>, 'Course saved.')
}
export async function saveComponentsAction(f: FormData) {
  const comps: Record<string, unknown>[] = []
  for (let i = 0; i < 40; i++) {
    if (!f.has(`c_name_${i}`)) continue
    comps.push({ id: n(f, `c_id_${i}`), name: s(f, `c_name_${i}`), max_score: num(f, `c_max_${i}`), weight: num(f, `c_weight_${i}`) })
  }
  await run(f, c => c.rpc('personal_set_components', { p_course_id: n(f, 'course_id'), p_components: comps }) as Promise<Res>, 'Assessment components saved.')
}

// ---- roster and enrolment -------------------------------------------------------------------------------------------------
export async function addStudentAction(f: FormData) {
  await run(f, c => c.rpc('personal_upsert_student', {
    p_id: n(f, 'id'), p_matric: s(f, 'matric'), p_name: s(f, 'name'), p_programme: n(f, 'programme'), p_level: n(f, 'level'), p_email: n(f, 'email'),
  }) as Promise<Res>, 'Student saved.')
}
export async function importStudentsAction(f: FormData) {
  const { rows } = parseCsv(await readText(f))
  if (rows.length === 0) fail(f, 'Nothing to import. Provide a file or paste rows with a header line.')
  const mapped = rows.map(r => ({
    matric: field(r, ['matric', 'matric_no', 'matric no', 'matriculation number', 'matriculation_number', 'reg no', 'reg_no', 'registration number', 'student id']),
    name: field(r, ['name', 'full name', 'full_name', 'student name', 'student']) ||
      [field(r, ['surname', 'last name']), field(r, ['first name', 'firstname', 'other names'])].filter(Boolean).join(' '),
    programme: field(r, ['programme', 'program', 'course of study']), level: field(r, ['level']), email: field(r, ['email', 'e-mail']),
  }))
  await run(f, c => c.rpc('personal_import_students', { p_rows: mapped }) as Promise<Res>, d => {
    const errs = (d?.errors ?? []) as { row: number; message: string }[]
    const base = `${d?.created ?? 0} added, ${d?.updated ?? 0} updated.`
    return errs.length ? `${base} ${errs.length} row(s) skipped: ${errs.slice(0, 3).map(e => `row ${e.row}: ${e.message}`).join(' ')}` : base
  })
}
export async function setStudentStatusAction(f: FormData) {
  await run(f, c => c.rpc('personal_set_student_status', { p_id: n(f, 'id'), p_active: s(f, 'active') === 'true' }) as Promise<Res>, 'Student updated.')
}
export async function enrolAllAction(f: FormData) {
  await run(f, c => c.rpc('personal_enroll_all', { p_course_id: n(f, 'course_id') }) as Promise<Res>, d => `${d ?? 0} student(s) enrolled.`)
}
export async function enrolSelectedAction(f: FormData) {
  const ids = f.getAll('student_ids').map(String).filter(Boolean)
  if (ids.length === 0) fail(f, 'Tick at least one student.')
  await run(f, c => c.rpc('personal_enroll', { p_course_id: n(f, 'course_id'), p_student_ids: ids }) as Promise<Res>, d => `${d ?? 0} student(s) enrolled.`)
}
export async function unenrolAction(f: FormData) {
  await run(f, c => c.rpc('personal_unenroll', { p_course_id: n(f, 'course_id'), p_student_id: n(f, 'student_id') }) as Promise<Res>, 'Student removed from this course.')
}

// ---- scores, finalisation -----------------------------------------------------------------------------------------------------
export async function saveScoresAction(f: FormData) {
  const items: Record<string, unknown>[] = []
  for (const [k, v] of f.entries()) {
    if (!k.startsWith('s__')) continue
    const [, enrollment_id, component_id] = k.split('__')
    items.push({ enrollment_id, component_id, score: String(v).trim() === '' ? null : String(v).trim() })
  }
  await run(f, c => c.rpc('personal_save_scores', { p_course_id: n(f, 'course_id'), p_scores: items }) as Promise<Res>, d => {
    const errs = (d?.errors ?? []) as { message: string }[]
    return errs.length ? `${d?.saved ?? 0} saved. ${errs.length} not saved: ${errs.slice(0, 2).map(e => e.message).join(' ')}` : `${d?.saved ?? 0} score(s) saved.`
  })
}
export async function importScoresAction(f: FormData) {
  const { rows } = parseCsv(await readText(f))
  if (rows.length === 0) fail(f, 'Nothing to import. Provide a file or paste rows with a header line.')
  const skip = ['name', 'full name', 'student name', 'surname', 'first name', 'total', 'grade', 'sn', 's/n', 'no', '#', 'programme', 'level', 'email']
  const matricAliases = ['matric', 'matric_no', 'matric no', 'matriculation number', 'matriculation_number', 'reg no', 'reg_no', 'registration number', 'student id']
  const mapped = rows.map(r => {
    const scores: Record<string, string> = {}
    for (const [k, v] of Object.entries(r)) {
      const key = k.trim().toLowerCase()
      if (matricAliases.includes(key) || skip.includes(key)) continue
      scores[k] = v
    }
    return { matric: field(r, matricAliases), scores }
  })
  await run(f, c => c.rpc('personal_import_scores', { p_course_id: n(f, 'course_id'), p_rows: mapped }) as Promise<Res>, d => {
    const errs = (d?.errors ?? []) as { row: number; message: string }[]
    const base = `${d?.saved ?? 0} score(s) imported.`
    return errs.length ? `${base} ${errs.length} problem(s): ${errs.slice(0, 3).map(e => `row ${e.row}: ${e.message}`).join(' ')}` : base
  })
}
export async function finaliseCourseAction(f: FormData) {
  await run(f, c => c.rpc('personal_finalise_course', { p_course_id: n(f, 'course_id'), p_allow_incomplete: f.get('allow_incomplete') === 'on' }) as Promise<Res>,
    d => `Course finalised: ${d?.graded ?? 0} graded, ${d?.incomplete ?? 0} incomplete.`)
}
export async function reopenCourseAction(f: FormData) {
  await run(f, c => c.rpc('personal_reopen_course', { p_course_id: n(f, 'course_id'), p_reason: s(f, 'reason') }) as Promise<Res>, 'Course reopened. The earlier results were cleared and the reason was recorded.')
}
