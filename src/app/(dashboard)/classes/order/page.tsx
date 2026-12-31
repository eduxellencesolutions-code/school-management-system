import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { sortClasses } from '@/lib/classes/order'
import { moveClass, resetClassOrder } from './actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const buildLABEL = (tx: (key: any) => string): Record<string, string> => ({ nursery: tx('nursery'), primary: tx('primary'), jss: 'JSS', sss: 'SSS' })

export default async function ClassOrderPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const tx = await getTx('auto.dashboardClassesOrderPage')
  const LABEL = buildLABEL(tx)
  const sp = await searchParams
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!profile?.organization_id) redirect('/classes')
  if (profile.role !== 'admin' && profile.role !== 'school_admin') redirect('/classes')

  const { data } = await supabase.from('groups').select('id, name, arm, school_level, sort_order').eq('organization_id', profile.organization_id).eq('is_active', true).eq('type', 'class')
  const list = sortClasses((data ?? []) as any[])
  const manual = list.some((g: any) => g.sort_order !== null && g.sort_order !== undefined)

  return (
    <div className="flex flex-col gap-5 max-w-2xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/classes" className="text-ink-muted hover:text-ink">{tx('classes')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{tx('classOrder')}</span>
      </div>
      <div>
        <h1 className="page-title">{tx('classOrder')}</h1>
        <p className="page-subtitle">{tx('classesAreOrderedAutomaticallyNursery')}</p>
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className={'rounded px-2 py-0.5 text-xs font-medium ' + (manual ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-800')}>{manual ? tx('customOrder') : tx('automaticOrder')}</span>
        {manual && (
          <form action={resetClassOrder}><button type="submit" className="text-xs underline">{tx('goBackToAutomaticOrder')}</button></form>
        )}
      </div>
      {sp.ok && <p className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">{tx('theOrderWasResetTo')}</p>}
      {sp.err && <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sp.err}</p>}
      <div className="card divide-y divide-surface-100">
        {list.map((g: any, i: number) => (
          <div key={g.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
            <span className="text-ink">{g.name}{g.arm ? ' ' + g.arm : ''} {g.school_level && <span className="ml-2 text-xs text-ink-faint">{LABEL[g.school_level] ?? g.school_level}</span>}</span>
            <span className="flex items-center gap-2">
              <form action={moveClass}><input type="hidden" name="id" value={g.id} /><input type="hidden" name="dir" value="up" /><button type="submit" disabled={i === 0} className="btn-secondary btn btn-sm disabled:opacity-40">{tx('up')}</button></form>
              <form action={moveClass}><input type="hidden" name="id" value={g.id} /><input type="hidden" name="dir" value="down" /><button type="submit" disabled={i === list.length - 1} className="btn-secondary btn btn-sm disabled:opacity-40">{tx('down')}</button></form>
            </span>
          </div>
        ))}
        {list.length === 0 && <p className="px-4 py-6 text-center text-sm text-ink-faint">{tx('noClassesYet')}</p>}
      </div>
    </div>
  )
}