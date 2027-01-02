'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { Loose } from '@/lib/personal/ctx'

export async function generateReportAction(f: FormData) {
  const kind = String(f.get('kind') ?? '')
  const termId = String(f.get('term_id') ?? '')
  const courseId = String(f.get('course_id') ?? '') || null
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const c = supabase as unknown as Loose
  const { data, error } = await c.rpc('personal_generate_report', { p_kind: kind, p_term_id: termId, p_course_id: courseId })
  if (error) redirect(`/solo-lecturer/reports?err=${encodeURIComponent(error.message.slice(0, 240))}`)
  revalidatePath('/solo-lecturer/reports')
  const d = data as { id: string; version_no: number; reused: boolean }
  redirect(`/solo-lecturer/reports/${d.id}?ok=${encodeURIComponent(d.reused ? `No changes since version ${d.version_no}, so that version was opened.` : `Version ${d.version_no} generated.`)}`)
}