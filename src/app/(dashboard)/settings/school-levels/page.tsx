import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { saveSchoolLevels, skipSchoolLevels } from './actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const buildLEVELS = (tx: (key: any) => string) => ([
  { key: 'nursery', title: tx('nurseryEarlyYears'), hint: tx('crechePreNurseryNurseryAnd'), example: 'Nursery 1, Nursery 2, Nursery 3' },
  { key: 'primary', title: tx('primary'), hint: tx('thePrimarySchoolYears'), example: 'Primary 1 to Primary 6' },
  { key: 'jss', title: tx('juniorSecondaryJss'), hint: tx('theFirstThreeSecondaryYears'), example: 'JSS 1 to JSS 3' },
  { key: 'sss', title: tx('seniorSecondarySss'), hint: tx('theLastThreeSecondaryYears'), example: 'SSS 1 to SSS 3' },
])

export default async function SchoolLevelsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const tx = await getTx('auto.dashboardSettingsSchoolLevelsPage')
  const LEVELS = buildLEVELS(tx)
  const sp = await searchParams
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!profile?.organization_id) redirect('/dashboard')
  if (profile.role !== 'admin' && profile.role !== 'school_admin') redirect('/settings')

  const { data: overview, error } = await supabase.rpc('get_school_levels_overview')
  const rows: any[] = (overview as any)?.levels ?? []
  const byKey = new Map<string, any>(rows.map((r: any) => [String(r.key), r] as [string, any]))
  const activeCount = rows.filter((r: any) => r.is_active).length
  const unassigned = Number((overview as any)?.unassigned_classes ?? 0)
  const firstTime = activeCount === 0

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <h1 className="page-title">{tx('schoolLevels')}</h1>
        <p className="page-subtitle">{tx('tellUsWhichLevelsYour')}</p>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <span className={'rounded px-2 py-0.5 text-xs font-medium ' + (activeCount > 0 ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-900')}>
          {activeCount > 0 ? tx('completed') : tx('pendingConfiguration')}
        </span>
        <span className="text-ink-muted">{activeCount > 0 ? activeCount + ' level(s) in use' : tx('optionalNothingElseIsBlocked')}</span>
      </div>

      {sp.ok && <p className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">{tx('yourSchoolLevelsWereSaved')}</p>}
      {sp.err && <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sp.err}</p>}
      {error && <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error.message}</p>}

      <form action={saveSchoolLevels} className="card p-5 flex flex-col gap-3">
        {firstTime && <input type="hidden" name="continue" value="1" />}
        {LEVELS.map((l) => {
          const r = byKey.get(l.key)
          return (
            <label key={l.key} className="flex items-start gap-3 rounded border border-surface-200 p-3">
              <input type="checkbox" name="levels" value={l.key} defaultChecked={!!r?.is_active} className="mt-1" />
              <span>
                <span className="block text-sm font-medium text-ink">{l.title}</span>
                <span className="block text-xs text-ink-muted">{l.hint} {tx('forExample')} {l.example}.</span>
                {r && (Number(r.classes) > 0 || Number(r.students) > 0) && (
                  <span className="mt-1 block text-xs text-ink-faint">{r.classes} {tx('classEsAnd')} {r.students} {tx('activeStudentSUseThis')}</span>
                )}
                {r?.configured && !r.is_active && <span className="mt-1 block text-xs text-amber-700">{tx('switchedOffExistingClassesStudents')}</span>}
              </span>
            </label>
          )
        })}
        {unassigned > 0 && <p className="text-xs text-ink-faint">{unassigned} {tx('existingClassEsHaveNo')}</p>}
        <div><button type="submit" className="btn-primary btn btn-sm">{firstTime ? tx('saveAndContinue') : tx('saveChanges')}</button></div>
      </form>

      {activeCount > 0 && (
        <div className="card p-5 flex flex-col gap-2">
          <p className="text-sm font-medium text-ink">{tx('suggestedClasses')}</p>
          <p className="text-xs text-ink-muted">{tx('weCanSuggestClassesFor')}</p>
          <div><Link href="/settings/school-levels/classes" className="btn-secondary btn btn-sm">{tx('reviewSuggestedClasses')}</Link></div>
        </div>
      )}

      {(unassigned > 0 || activeCount > 0) && (
        <div className="card p-5 flex flex-col gap-2">
          <p className="text-sm font-medium text-ink">{tx('yourExistingClasses')}</p>
          <div className="flex flex-wrap gap-3 text-sm">
            {unassigned > 0 && activeCount > 0 && <Link href="/settings/school-levels/assign" className="btn-secondary btn btn-sm">{tx('assignLevelsTo')} {unassigned} {tx('classEs')}</Link>}
            <Link href="/classes/order" className="btn-secondary btn btn-sm">{tx('changeClassOrder')}</Link>
          </div>
        </div>
      )}

      {firstTime && (
        <form action={skipSchoolLevels} className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-secondary btn btn-sm">{tx('skipForNow')}</button>
          <Link href="/dashboard" className="text-sm underline">{tx('configureLaterFromTheDashboard')}</Link>
        </form>
      )}
    </div>
  )
}