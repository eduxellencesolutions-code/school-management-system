'use server'

import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

const BASE = '/settings/school-levels'

export async function saveSchoolLevels(formData: FormData): Promise<void> {
  const supabase = await createClient()
  const levels = formData.getAll('levels').map(String)
  const proceed = String(formData.get('continue') ?? '') === '1'
  const { error } = await supabase.rpc('save_school_levels', { p_levels: levels })
  if (error) redirect(BASE + '?err=' + encodeURIComponent(error.message))
  revalidatePath(BASE)
  revalidatePath('/classes')
  if (proceed && levels.length > 0) redirect('/setup/next')
  redirect(BASE + '?ok=1')
}

export async function skipSchoolLevels(): Promise<void> {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { error } = await supabase
    .from('setup_flow_skips')
    .upsert({ user_id: user.id, flow: 'k12', step_key: 'school_levels' }, { onConflict: 'user_id,flow,step_key' })
  if (error) redirect(BASE + '?err=' + encodeURIComponent('Could not skip this step. Has the setup_flow_skips table been created?'))
  redirect('/setup/next')
}