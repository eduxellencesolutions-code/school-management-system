'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { Loose } from '@/lib/personal/ctx'

export async function setReminderPrefsAction(f: FormData) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const c = supabase as unknown as Loose
  const { error } = await c.rpc('personal_set_reminder_prefs', { p_email: f.get('email') === 'on' })
  if (error) redirect(`/reminder-settings?err=${encodeURIComponent(error.message.slice(0, 200))}`)
  redirect('/reminder-settings?ok=Saved.')
}