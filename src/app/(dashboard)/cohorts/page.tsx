// FILE: src/app/(dashboard)/cohorts/page.tsx
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { getTranslations as getTx } from 'next-intl/server'

export default async function CohortsPage() {
  const tx = await getTx('auto.dashboardCohortsPage')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user!.id).single()

  const { data: cohorts } = await supabase
    .from('groups')
    .select('id, name, code, level, programmes(name), terms(name)')
    .eq('organization_id', profile?.organization_id)
    .eq('type', 'cohort')
    .order('name')

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title mb-1">{tx('cohorts')}</h1>
          <p className="page-subtitle">{tx('levelCohortsWithinAProgramme')}</p>
        </div>
        <Link href="/cohorts/new" className="btn-primary btn">{tx('addCohort')}</Link>
      </div>

      {!cohorts || cohorts.length === 0 ? (
        <p className="text-sm text-ink-faint">{tx('noCohortsYet')}</p>
      ) : (
        <div className="card divide-y divide-surface-200">
          {cohorts.map((c: any) => (
            <div key={c.id} className="p-4 flex items-center justify-between">
              <div>
                <p className="font-medium text-ink">{c.name}</p>
                <p className="text-xs text-ink-muted">{c.programmes?.name} · {c.level} · {c.terms?.name}</p>
              </div>
              <div className="flex gap-3">
                <Link href={`/courses?group_id=${c.id}`} className="text-xs text-brand-500 hover:underline">{tx('viewCourses')}</Link>
                <Link href={`/cohorts/${c.id}/register`} className="text-xs text-brand-500 hover:underline">{tx('registerStudents')}</Link>
                <Link href={`/cohorts/${c.id}/bulk-register`} className="text-xs text-brand-500 hover:underline">{tx('bulkRegister')}</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}