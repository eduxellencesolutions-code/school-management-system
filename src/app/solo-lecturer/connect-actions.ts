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

function backOf(f: FormData): string {
  const b = s(f, 'back')
  return b.startsWith('/solo-lecturer/') && !b.startsWith('//') ? b : '/solo-lecturer/courses'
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
  revalidatePath('/solo-lecturer', 'layout')
  redirect(withParam(back, 'ok', typeof ok === 'function' ? ok(res.data) : ok))
}

export async function createInviteAction(f: FormData) {
  await run(f, c => c.rpc('personal_create_invite', { p_course_id: n(f, 'course_id'), p_max_uses: num(f, 'max_uses'), p_days: num(f, 'days') }) as Promise<Res>,
    'Invitation created. Share the link or code with your students.')
}
export async function revokeInviteAction(f: FormData) {
  await run(f, c => c.rpc('personal_revoke_invite', { p_id: n(f, 'id') }) as Promise<Res>, 'Invitation closed. It can no longer be used.')
}
export async function decideJoinAction(f: FormData) {
  const approve = s(f, 'decision') === 'approve'
  await run(f, c => c.rpc('personal_decide_join', { p_request_id: n(f, 'id'), p_approve: approve, p_note: n(f, 'note') }) as Promise<Res>,
    d => (approve ? (d?.enrolled_now ? 'Approved, and the student was added to this course.' : 'Approved. The student is now linked.') : 'Request declined.'))
}
export async function releaseResultsAction(f: FormData) {
  await run(f, c => c.rpc('personal_release_results', { p_course_id: n(f, 'course_id') }) as Promise<Res>,
    d => `Released to ${d?.released ?? 0} student(s); ${d?.corrected ?? 0} corrected; ${d?.unchanged ?? 0} unchanged. ${d?.not_linked ?? 0} student(s) have not joined, so they received nothing.`)
}
export async function replyQueryAction(f: FormData) {
  await run(f, c => c.rpc('personal_lecturer_reply_query', { p_release_id: n(f, 'release_id'), p_message: s(f, 'message'), p_resolve: f.get('resolve') === 'on' }) as Promise<Res>, 'Reply sent.')
}