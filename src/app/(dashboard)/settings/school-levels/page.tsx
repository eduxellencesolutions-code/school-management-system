import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { saveSchoolLevels, skipSchoolLevels } from './actions'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const LEVELS = [
  { key: 'nursery', title: 'Nursery / Early Years', hint: 'Creche, pre-nursery, nursery and kindergarten classes.', example: 'Nursery 1, Nursery 2, Nursery 3' },
  { key: 'primary', title: 'Primary', hint: 'The primary school years.', example: 'Primary 1 to Primary 6' },
  { key: 'jss', title: 'Junior Secondary (JSS)', hint: 'The first three secondary years.', example: 'JSS 1 to JSS 3' },
  { key: 'sss', title: 'Senior Secondary (SSS)', hint: 'The last three secondary years.', example: 'SSS 1 to SSS 3' },
]

export default async function SchoolLevelsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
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
        <h1 className="page-title">School levels</h1>
        <p className="page-subtitle">Tell us which levels your school runs. Choose any combination, including just one. You can change this at any time.</p>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <span className={'rounded px-2 py-0.5 text-xs font-medium ' + (activeCount > 0 ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-900')}>
          {activeCount > 0 ? 'Completed' : 'Pending configuration'}
        </span>
        <span className="text-ink-muted">{activeCount > 0 ? activeCount + ' level(s) in use' : 'Optional. Nothing else is blocked while this is pending.'}</span>
      </div>

      {sp.ok && <p className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">Your school levels were saved.</p>}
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
                <span className="block text-xs text-ink-muted">{l.hint} For example: {l.example}.</span>
                {r && (Number(r.classes) > 0 || Number(r.students) > 0) && (
                  <span className="mt-1 block text-xs text-ink-faint">{r.classes} class(es) and {r.students} active student(s) use this level. Switching it off keeps all of their records.</span>
                )}
                {r?.configured && !r.is_active && <span className="mt-1 block text-xs text-amber-700">Switched off. Existing classes, students and results are kept.</span>}
              </span>
            </label>
          )
        })}
        {unassigned > 0 && <p className="text-xs text-ink-faint">{unassigned} existing class(es) have no level yet. They are unchanged, and you can assign levels to them later.</p>}
        <div><button type="submit" className="btn-primary btn btn-sm">{firstTime ? 'Save and continue' : 'Save changes'}</button></div>
      </form>

      {activeCount > 0 && (
        <div className="card p-5 flex flex-col gap-2">
          <p className="text-sm font-medium text-ink">Suggested classes</p>
          <p className="text-xs text-ink-muted">We can suggest classes for the levels you selected. Nothing is created until you confirm, and you can rename or leave out any class.</p>
          <div><Link href="/settings/school-levels/classes" className="btn-secondary btn btn-sm">Review suggested classes</Link></div>
        </div>
      )}

      {(unassigned > 0 || activeCount > 0) && (
        <div className="card p-5 flex flex-col gap-2">
          <p className="text-sm font-medium text-ink">Your existing classes</p>
          <div className="flex flex-wrap gap-3 text-sm">
            {unassigned > 0 && activeCount > 0 && <Link href="/settings/school-levels/assign" className="btn-secondary btn btn-sm">Assign levels to {unassigned} class(es)</Link>}
            <Link href="/classes/order" className="btn-secondary btn btn-sm">Change class order</Link>
          </div>
        </div>
      )}

      {firstTime && (
        <form action={skipSchoolLevels} className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn-secondary btn btn-sm">Skip for now</button>
          <Link href="/dashboard" className="text-sm underline">Configure later from the dashboard</Link>
        </form>
      )}
    </div>
  )
}