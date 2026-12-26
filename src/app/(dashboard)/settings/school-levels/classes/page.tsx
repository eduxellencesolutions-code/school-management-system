import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { createSuggestedClasses } from './actions'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const ORDER = ['nursery', 'primary', 'jss', 'sss']
const SUGGEST: Record<string, { title: string; names: string[] }> = {
  nursery: { title: 'Nursery / Early Years', names: ['Nursery 1', 'Nursery 2', 'Nursery 3'] },
  primary: { title: 'Primary', names: ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'] },
  jss: { title: 'Junior Secondary (JSS)', names: ['JSS 1', 'JSS 2', 'JSS 3'] },
  sss: { title: 'Senior Secondary (SSS)', names: ['SSS 1', 'SSS 2', 'SSS 3'] },
}

export default async function SuggestedClassesPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!profile?.organization_id) redirect('/dashboard')
  if (profile.role !== 'admin' && profile.role !== 'school_admin') redirect('/classes')

  const { data: lv } = await supabase.from('school_levels').select('level_key').eq('organization_id', profile.organization_id).eq('is_active', true)
  const active = ORDER.filter((k) => ((lv ?? []) as any[]).some((r) => r.level_key === k))
  const { data: existing } = await supabase.from('groups').select('name').eq('organization_id', profile.organization_id).eq('is_active', true)
  const have = new Set<string>(((existing ?? []) as any[]).map((g) => String(g.name).toLowerCase()))

  if (active.length === 0) {
    return (
      <div className="flex flex-col gap-4 max-w-2xl">
        <h1 className="page-title">Suggested classes</h1>
        <p className="text-sm text-ink-muted">Suggested classes depend on the levels your school offers, so we need those first. It only takes a moment, and you can create classes without it if you prefer.</p>
        <div className="flex gap-3">
          <Link href="/settings/school-levels" className="btn-primary btn btn-sm">Choose school levels</Link>
          <Link href="/classes/new" className="btn-secondary btn btn-sm">Create a class manually</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <h1 className="page-title">Suggested classes</h1>
        <p className="page-subtitle">These are only suggestions. Tick the classes you want, rename any of them, or add your own. Nothing is created until you press the button.</p>
      </div>
      {sp.err && <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sp.err}</p>}
      <form action={createSuggestedClasses} className="flex flex-col gap-4">
        {active.map((level) => {
          const s = SUGGEST[level]
          const rows = [...s.names, '', '']
          return (
            <div key={level} className="card p-5 flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink">{s.title}</h2>
              {rows.map((name, i) => (
                <label key={i} className="flex items-center gap-3 text-sm">
                  <input type="checkbox" name="pick" value={level + '|' + i} defaultChecked={name !== '' && !have.has(name.toLowerCase())} />
                  <input type="text" name={'n_' + level + '_' + i} defaultValue={name} placeholder="Add your own class" className="input input-sm max-w-xs" />
                  {name !== '' && have.has(name.toLowerCase()) && <span className="text-xs text-ink-faint">Already exists</span>}
                </label>
              ))}
            </div>
          )
        })}
        <div className="card p-5 flex flex-col gap-2">
          <label className="text-sm font-medium text-ink">Class arms (optional)</label>
          <input type="text" name="arms" placeholder="e.g. A, B, C or Gold, Blue" className="input max-w-xs" />
          <p className="text-xs text-ink-muted">If you enter arms, each ticked class is created once per arm, for example Primary 4 A and Primary 4 B. Leave this empty for one class each. Arms are not levels and not classes.</p>
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" className="btn-primary btn btn-sm">Create selected classes</button>
          <Link href="/classes/new" className="text-sm underline">Create one class manually instead</Link>
        </div>
      </form>
    </div>
  )
}