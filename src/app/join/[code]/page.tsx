import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { joinCourseAction } from '../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function JoinPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.joinCodePage')
  const { code } = await params
  const sp = await searchParams
  const err = typeof sp.err === 'string' ? sp.err : ''
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  const { data } = await (supabase as unknown as { rpc: (n: string, a: object) => Promise<{ data: any }> }).rpc('personal_invite_preview', { p_code: code })
  const p = (data ?? {}) as { valid?: boolean; course_code?: string; course_title?: string; lecturer_name?: string; institution?: string }
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-surface-50">
      <div className="card p-6 w-full max-w-md flex flex-col gap-4">
        <h1 className="text-lg font-semibold text-ink">{tx('joinAClassOnEduxellence')}</h1>
        {!p.valid ? (
          <p className="text-sm text-ink-muted">{tx('thisInvitationIsNotValid')}</p>
        ) : (
          <>
            <div className="text-sm text-ink-muted">
              <p className="text-ink font-medium">{p.course_code}: {p.course_title}</p>
              <p>{tx('lecturer')} {p.lecturer_name}{p.institution ? `, ${p.institution}` : ''}</p>
            </div>
            {err && <p className="text-sm text-red-600">{err}</p>}
            {user ? (
              <form action={joinCourseAction} className="flex flex-col gap-3">
                <input type="hidden" name="code" value={code} /><input type="hidden" name="from" value="join" />
                <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('yourMatriculationOrRegistrationNumber')}</label><input name="matric" required className="input" /></div>
                <button type="submit" className="btn-primary btn">{tx('joinThisClass')}</button>
                <p className="text-xs text-ink-faint">{tx('youNeedAStudentAccount')}</p>
              </form>
            ) : (
              <div className="flex flex-col gap-2 text-sm">
                <p className="text-ink-muted">{tx('signInOrCreateA')}</p>
                <div className="flex gap-2"><Link href="/login" className="btn-primary btn-sm btn">{tx('signIn')}</Link><Link href="/signup" className="btn-secondary btn-sm btn">{tx('createAStudentAccount')}</Link></div>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  )
}