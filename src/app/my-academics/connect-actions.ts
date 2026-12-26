'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { Loose } from '@/lib/personal/ctx'

type Res = { data: any; error: { message: string } | null }
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const n = (f: FormData, k: string): string | null => { const v = s(f, k); return v === '' ? null : v }
const BACK = '/my-academics/results'

function withParam(k: string, v: string): string {
  return `${BACK}?${k}=${encodeURIComponent(v.slice(0, 240))}`
}
async function run(fn: (c: Loose) => Promise<Res>, ok: string) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const res = await fn(supabase as unknown as Loose)
  if (res.error) redirect(withParam('err', res.error.message))
  revalidatePath('/my-academics', 'layout')
  redirect(withParam('ok', ok))
}

export async function acceptReleaseAction(f: FormData) {
  await run(c => c.rpc('personal_accept_release', { p_release_id: n(f, 'release_id'), p_term_id: n(f, 'term_id'), p_replace: f.get('replace') === 'on' }) as Promise<Res>,
    'Added to your record. It is labelled lecturer-released and cannot be edited, only queried.')
}
export async function queryReleaseAction(f: FormData) {
  await run(c => c.rpc('personal_query_release', { p_release_id: n(f, 'release_id'), p_message: s(f, 'message') }) as Promise<Res>,
    'Your query was sent to the lecturer. Your record is unchanged.')
}