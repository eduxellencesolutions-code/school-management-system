'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { parseCsv, field } from '@/lib/personal/csv'
import type { Loose } from '@/lib/personal/ctx'
import type { ImportResult } from '@/lib/personal/importTypes'

type Res = { data: any; error: { message: string } | null }
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const n = (f: FormData, k: string): string | null => { const v = s(f, k); return v === '' ? null : v }
const num = (f: FormData, k: string): number | null => { const v = s(f, k); if (v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null }

function backOf(f: FormData): string {
  const b = s(f, 'back')
  return b.startsWith('/my-academics') && !b.startsWith('//') ? b : '/my-academics/catalogue'
}
function withParam(back: string, k: string, v: string): string {
  const u = new URL(back, 'http://local')
  u.searchParams.delete('ok'); u.searchParams.delete('err')
  u.searchParams.set(k, v)
  return u.pathname + u.search
}
async function run(f: FormData, fn: (c: Loose) => Promise<Res>, ok: string | ((d: any) => string)) {
  const back = backOf(f)
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const res = await fn(supabase as unknown as Loose)
  if (res.error) redirect(withParam(back, 'err', res.error.message.slice(0, 240)))
  revalidatePath('/my-academics', 'layout')
  redirect(withParam(back, 'ok', typeof ok === 'function' ? ok(res.data) : ok))
}
async function client(): Promise<Loose | null> {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  return user ? (supabase as unknown as Loose) : null
}
function summarise(d: any, committed: boolean, verbs: (d: any) => string): ImportResult {
  const errs = ((d?.errors ?? []) as { row: number; code?: string; message: string }[])
  const problems = errs.slice(0, 30).map(e => `Row ${e.row}${e.code ? ` (${e.code})` : ''}: ${e.message}`)
  const head = committed ? verbs(d) : `Preview only, nothing saved yet. ${verbs(d)}`
  return { ok: true, committed, message: errs.length ? `${head} ${errs.length} row(s) have problems and will be skipped.` : head, problems }
}

export async function importCatalogueAction(input: { text: string; commit: boolean }): Promise<ImportResult> {
  const c = await client()
  if (!c) return { ok: false, committed: false, message: 'Your session expired. Sign in again.', problems: [] }
  const { rows } = parseCsv(input.text)
  if (rows.length === 0) return { ok: false, committed: false, message: 'Nothing to import. Add a header line and at least one row.', problems: [] }
  const mapped = rows.map(r => ({
    code: field(r, ['code', 'course code', 'course_code']), title: field(r, ['title', 'course title', 'course_title', 'name']),
    credit_unit: field(r, ['credit_unit', 'credit unit', 'credit units', 'units', 'credits', 'cu']), level: field(r, ['level']),
    semester_no: field(r, ['semester_no', 'semester', 'semester number']), category: field(r, ['category', 'type', 'status']),
    prerequisites: field(r, ['prerequisites', 'prerequisite', 'pre-requisites', 'prereq']), required: field(r, ['required', 'core']),
  }))
  const { data, error } = await c.rpc('personal_catalogue_import', { p_rows: mapped, p_commit: input.commit })
  if (error) return { ok: false, committed: false, message: error.message, problems: [] }
  if (input.commit) revalidatePath('/my-academics', 'layout')
  return summarise(data, input.commit, d => `${d?.created ?? 0} course(s) ${input.commit ? 'added' : 'would be added'}, ${d?.updated ?? 0} ${input.commit ? 'updated' : 'would be updated'}.`)
}
export async function importCoursesAction(input: { termId: string; text: string; commit: boolean }): Promise<ImportResult> {
  const c = await client()
  if (!c) return { ok: false, committed: false, message: 'Your session expired. Sign in again.', problems: [] }
  const { rows } = parseCsv(input.text)
  if (rows.length === 0) return { ok: false, committed: false, message: 'Nothing to import. Add a header line and at least one row.', problems: [] }
  const mapped = rows.map(r => ({
    code: field(r, ['code', 'course code', 'course_code']), title: field(r, ['title', 'course title', 'course_title', 'name']),
    credit_unit: field(r, ['credit_unit', 'credit unit', 'credit units', 'units', 'credits', 'cu']), score: field(r, ['score', 'total', 'mark', 'marks']),
    grade: field(r, ['grade', 'letter grade', 'letter']),
  }))
  const { data, error } = await c.rpc('personal_student_import_courses', { p_term_id: input.termId, p_rows: mapped, p_commit: input.commit })
  if (error) return { ok: false, committed: false, message: error.message, problems: [] }
  if (input.commit) revalidatePath('/my-academics', 'layout')
  return summarise(data, input.commit, d => `${d?.saved ?? 0} course(s) ${input.commit ? 'added' : 'would be added'}.`)
}

export async function saveCatalogueAction(f: FormData) {
  await run(f, c => c.rpc('personal_catalogue_save', {
    p_id: n(f, 'id'), p_code: s(f, 'code'), p_title: n(f, 'title'), p_credit: num(f, 'credit_unit'), p_level: n(f, 'level'), p_sem: num(f, 'semester_no'),
    p_category: s(f, 'category') || 'compulsory', p_prereqs: n(f, 'prerequisites'), p_required: f.get('required') === 'on',
  }) as Promise<Res>, 'Catalogue course saved.')
}
export async function deleteCatalogueAction(f: FormData) {
  await run(f, c => c.rpc('personal_catalogue_delete', { p_id: n(f, 'id') }) as Promise<Res>, 'Removed from the catalogue. Your records are unchanged.')
}
export async function copyCoursesAction(f: FormData) {
  await run(f, c => c.rpc('personal_copy_courses', { p_from_term: n(f, 'from_term'), p_to_term: n(f, 'to_term') }) as Promise<Res>,
    d => `${d ?? 0} course(s) copied with no results. Enter the new results as they come.`)
}
export async function addFromCatalogueAction(f: FormData) {
  const codes = f.getAll('codes').map(String).filter(Boolean)
  await run(f, c => c.rpc('personal_add_from_catalogue', { p_term_id: n(f, 'term_id'), p_codes: codes }) as Promise<Res>, d => `${d ?? 0} course(s) added to the semester.`)
}
export async function savePlanAction(f: FormData) {
  const lines = s(f, 'classification').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  const bands = lines.map(l => {
    const parts = (l.includes('|') ? l.split('|') : l.split(',')).map(x => x.trim())
    return { label: parts[0] ?? '', min_cgpa: parts[1] ?? '' }
  })
  await run(f, c => c.rpc('personal_plan_save', { p_required: num(f, 'required_credits'), p_duration: num(f, 'duration_semesters'), p_max: num(f, 'max_semester_credits'), p_classification: bands }) as Promise<Res>,
    'Degree plan saved.')
}