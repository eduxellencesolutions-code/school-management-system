'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { Loose } from '@/lib/personal/ctx'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

export async function joinCourseAction(f: FormData) {
  const code = s(f, 'code')
  const from = s(f, 'from') === 'courses' ? 'courses' : 'join'
  const fail = (msg: string): never => {
    const base = from === 'courses' ? '/my-academics/courses' : `/join/${encodeURIComponent(code)}`
    redirect(`${base}?err=${encodeURIComponent(msg.slice(0, 240))}`)
  }
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const c = supabase as unknown as Loose
  const { data, error } = await c.rpc('personal_join_course', { p_code: code, p_matric: s(f, 'matric') })
  if (error) fail(error.message)
  const r = (data ?? {}) as { status?: string; message?: string; course_code?: string }
  if (r.status === 'invalid') fail(r.message ?? 'This invitation is not valid.')
  const msg = r.status === 'joined'
    ? `You have joined ${r.course_code}. Results your lecturer releases will appear under Released results.`
    : `Request sent for ${r.course_code}. Your lecturer must approve it before results can reach you.`
  redirect(`/my-academics/courses?ok=${encodeURIComponent(msg)}`)
}