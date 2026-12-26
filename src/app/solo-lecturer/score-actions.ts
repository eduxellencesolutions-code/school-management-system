'use server'

import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { Loose } from '@/lib/personal/ctx'

export async function saveScoreCellAction(input: { courseId: string; enrollmentId: string; componentId: string; value: string }): Promise<{ ok: boolean; message?: string }> {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return { ok: false, message: 'Your session expired. Sign in again.' }
  const c = supabase as unknown as Loose
  const { data, error } = await c.rpc('personal_save_scores', {
    p_course_id: input.courseId,
    p_scores: [{ enrollment_id: input.enrollmentId, component_id: input.componentId, score: input.value.trim() === '' ? null : input.value.trim() }],
  })
  if (error) return { ok: false, message: error.message }
  const errs = ((data as { errors?: { message: string }[] } | null)?.errors ?? [])
  if (errs.length > 0) return { ok: false, message: errs[0].message }
  return { ok: true }
}