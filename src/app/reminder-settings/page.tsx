import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { setReminderPrefsAction } from './actions'
import type { Loose } from '@/lib/personal/ctx'

export const dynamic = 'force-dynamic'

export default async function ReminderSettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const c = supabase as unknown as Loose
  const { data, error } = await c.rpc('personal_get_reminder_prefs')
  const ok = typeof sp.ok === 'string' ? sp.ok : ''
  const err = typeof sp.err === 'string' ? sp.err : ''
  const enabled = (data as { email_enabled?: boolean } | null)?.email_enabled !== false
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-surface-50">
      <div className="card p-6 w-full max-w-md flex flex-col gap-4">
        <h1 className="text-lg font-semibold text-ink">Email reminders</h1>
        {error ? <p className="text-sm text-ink-muted">{error.message}</p> : (
          <form action={setReminderPrefsAction} className="flex flex-col gap-3">
            <p className="text-sm text-ink-muted">We email you about things in your records that need attention: academic terms and semesters that are ending or have ended, courses and reports waiting to be finalised, missing dates, research milestones and supervisor meetings, and for lecturers, students waiting for approval or with open queries about released results.</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="email" defaultChecked={enabled} /> Send me email reminders</label>
            <button type="submit" className="btn-primary btn">Save</button>
            {ok && <p className="text-sm text-green-700">{ok}</p>}
            {err && <p className="text-sm text-red-600">{err}</p>}
          </form>
        )}
        <Link href="/" className="text-sm text-brand-600 hover:underline">Back</Link>
      </div>
    </main>
  )
}
