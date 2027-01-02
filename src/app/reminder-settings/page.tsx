import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { setReminderPrefsAction } from './actions'
import type { Loose } from '@/lib/personal/ctx'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function ReminderSettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.reminderSettingsPage')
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
        <h1 className="text-lg font-semibold text-ink">{tx('emailReminders')}</h1>
        {error ? <p className="text-sm text-ink-muted">{error.message}</p> : (
          <form action={setReminderPrefsAction} className="flex flex-col gap-3">
            <p className="text-sm text-ink-muted">{tx('weEmailYouAboutThings')}</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="email" defaultChecked={enabled} /> {tx('sendMeEmailReminders')}</label>
            <button type="submit" className="btn-primary btn">{tx('save')}</button>
            {ok && <p className="text-sm text-green-700">{ok}</p>}
            {err && <p className="text-sm text-red-600">{err}</p>}
          </form>
        )}
        <Link href="/" className="text-sm text-brand-600 hover:underline">{tx('back')}</Link>
      </div>
    </main>
  )
}
