'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import type { Loose } from '@/lib/personal/ctx'

type Res = { data: any; error: { message: string } | null }
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const n = (f: FormData, k: string): string | null => { const v = s(f, k); return v === '' ? null : v }
const num = (f: FormData, k: string): number | null => { const v = s(f, k); if (v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null }
// Date-times are stored exactly as typed (treated as UTC) so they display the same everywhere.
const stamp = (f: FormData, k: string): string | null => { const v = s(f, k); if (!v) return null; const d = new Date(`${v.length === 16 ? v + ':00' : v}Z`); return Number.isNaN(d.getTime()) ? null : d.toISOString() }

function backOf(f: FormData): string {
  const b = s(f, 'back')
  return b.startsWith('/my-academics/research') && !b.startsWith('//') ? b : '/my-academics/research'
}
function withParam(back: string, k: string, v: string): string {
  const u = new URL(back, 'http://local')
  u.searchParams.delete('ok'); u.searchParams.delete('err')
  u.searchParams.set(k, v)
  return u.pathname + u.search
}
async function run(f: FormData, fn: (c: Loose) => Promise<Res>, ok: string, cleanup?: (data: any) => Promise<void>) {
  const back = backOf(f)
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const res = await fn(supabase as unknown as Loose)
  if (res.error) redirect(withParam(back, 'err', res.error.message.slice(0, 240)))
  if (cleanup) { try { await cleanup(res.data) } catch { /* best effort */ } }
  revalidatePath('/my-academics', 'layout')
  redirect(withParam(back, 'ok', ok))
}
const removeFiles = async (paths: unknown) => {
  const list = (Array.isArray(paths) ? paths : [paths]).filter((p): p is string => typeof p === 'string' && p.length > 0)
  if (list.length) await hrServiceClient().storage.from('personal-evidence').remove(list)
}

export async function saveProgrammeAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_save_profile', {
    p_qualification: s(f, 'qualification'), p_programme_type: s(f, 'programme_type'), p_study_mode: n(f, 'study_mode'), p_programme_name: n(f, 'programme_name'),
    p_research_title: n(f, 'research_title'), p_research_area: n(f, 'research_area'), p_start: n(f, 'start'), p_expected: n(f, 'expected'),
  }) as Promise<Res>, 'Programme saved.')
}
export async function seedMilestonesAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_seed_milestones', { p_set: n(f, 'set') }) as Promise<Res>, 'Milestones added. Edit, reorder or remove any of them.')
}
export async function saveMilestoneAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_save_milestone', {
    p_id: n(f, 'id'), p_title: s(f, 'title'), p_description: n(f, 'description'), p_start: n(f, 'start'), p_target: n(f, 'target'), p_completed: n(f, 'completed'),
    p_status: s(f, 'status') || 'not_started', p_feedback: n(f, 'feedback'), p_notes: n(f, 'notes'), p_is_key: f.get('is_key') === 'on', p_sequence: num(f, 'sequence'),
  }) as Promise<Res>, 'Milestone saved.')
}
export async function deleteMilestoneAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_delete_milestone', { p_id: n(f, 'id') }) as Promise<Res>, 'Milestone removed.', removeFiles)
}
export async function extendMilestoneAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_extend_milestone', { p_id: n(f, 'id'), p_new_target: n(f, 'new_target'), p_reason: s(f, 'reason'), p_approved_by: n(f, 'approved_by') }) as Promise<Res>, 'Extension recorded. The history is kept.')
}
export async function saveSupervisorAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_save_supervisor', {
    p_id: n(f, 'id'), p_role: s(f, 'role'), p_name: s(f, 'name'), p_email: n(f, 'email'), p_phone: n(f, 'phone'), p_affiliation: n(f, 'affiliation'), p_notes: n(f, 'notes'),
  }) as Promise<Res>, 'Supervisor saved.')
}
export async function deleteSupervisorAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_delete_supervisor', { p_id: n(f, 'id') }) as Promise<Res>, 'Supervisor removed.')
}
export async function saveMeetingAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_save_meeting', {
    p_id: n(f, 'id'), p_supervisor_id: n(f, 'supervisor_id'), p_at: stamp(f, 'meeting_at'), p_location: n(f, 'location'), p_status: s(f, 'status') || 'scheduled',
    p_notes: n(f, 'notes'), p_action_points: n(f, 'action_points'), p_feedback_status: s(f, 'feedback_status') || 'none', p_next_at: stamp(f, 'next_at'),
  }) as Promise<Res>, 'Meeting saved.')
}
export async function deleteMeetingAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_delete_meeting', { p_id: n(f, 'id') }) as Promise<Res>, 'Meeting removed.')
}
export async function deleteResearchFileAction(f: FormData) {
  await run(f, c => c.rpc('personal_pg_delete_evidence', { p_id: n(f, 'id') }) as Promise<Res>, 'File removed.', removeFiles)
}