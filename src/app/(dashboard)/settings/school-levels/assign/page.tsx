import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { levelRank, sortClasses } from '@/lib/classes/order'
import { assignClassLevels } from './actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ORDER = ['nursery', 'primary', 'jss', 'sss']
const buildTITLE = (tx: (key: any) => string): Record<string, string> => ({ nursery: tx('nurseryEarlyYears'), primary: tx('primary'), jss: tx('juniorSecondaryJss'), sss: tx('seniorSecondarySss') })
const GUESS: Record<number, string> = { 1: 'nursery', 2: 'primary', 3: 'jss', 4: 'sss' }

export default async function AssignLevelsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const tx = await getTx('auto.dashboardSettingsSchoolLevelsAssignPage')
  const TITLE = buildTITLE(tx)
  const sp = await searchParams
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!profile?.organization_id) redirect('/dashboard')
  if (profile.role !== 'admin' && profile.role !== 'school_admin') redirect('/classes')

  const { data: lv } = await supabase.from('school_levels').select('level_key').eq('organization_id', profile.organization_id).eq('is_active', true)
  const active = ORDER.filter((k) => ((lv ?? []) as any[]).some((r) => r.level_key === k))
  const { data } = await supabase.from('groups').select('id, name, arm, school_level, sort_order').eq('organization_id', profile.organization_id).eq('is_active', true).eq('type', 'class').is('school_level', null)
  const rows = sortClasses((data ?? []) as any[])

  if (active.length === 0) {
    return (
      <div className="flex flex-col gap-4 max-w-2xl">
        <h1 className="page-title">{tx('assignLevelsToClasses')}</h1>
        <p className="text-sm text-ink-muted">{tx('chooseTheLevelsYourSchool')}</p>
        <div><Link href="/settings/school-levels" className="btn-primary btn btn-sm">{tx('chooseSchoolLevels')}</Link></div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 max-w-2xl">
      <div>
        <h1 className="page-title">{tx('assignLevelsToClasses')}</h1>
        <p className="page-subtitle">{tx('yourExistingClassesKeepAll')}</p>
      </div>
      {sp.ok && <p className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">{sp.ok} {tx('classEsUpdated')}</p>}
      {sp.err && <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sp.err}</p>}
      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">{tx('everyClassAlreadyHasA')}</p>
      ) : (
        <form action={assignClassLevels} className="card p-5 flex flex-col gap-3">
          {rows.map((g: any) => {
            const guess = GUESS[levelRank(g)]
            return (
              <div key={g.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink">{g.name}{g.arm ? ' ' + g.arm : ''}</span>
                <select name={'lvl_' + g.id} defaultValue={guess && active.includes(guess) ? guess : ''} className="input input-sm max-w-xs">
                  <option value="">{tx('leaveUnassigned')}</option>
                  {active.map((k) => <option key={k} value={k}>{TITLE[k]}</option>)}
                </select>
              </div>
            )
          })}
          <div><button type="submit" className="btn-primary btn btn-sm">{tx('saveLevels')}</button></div>
        </form>
      )}
    </div>
  )
}