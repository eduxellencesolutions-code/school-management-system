// FILE: src/app/parent/results/page.tsx
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import type { ResultsBundle } from '@/lib/results/bundleTypes'

export default async function ParentResultsPage() {
  const t = await getTranslations('parentResults')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: parentAccount } = await supabase
    .from('parent_accounts')
    .select('id')
    .eq('auth_user_id', authUser.id)
    .single()
  if (!parentAccount) redirect('/login')

  const { data, error } = await supabase.rpc('get_my_linked_tertiary_bundles')
  const payload = (data ?? null) as { children?: ResultsBundle[]; unavailable_count?: number } | null
  const children = error ? [] : (payload?.children ?? [])

  return (
    <div className="min-h-screen bg-surface-50">
      <div className="max-w-3xl mx-auto px-6 py-8">
        <h1 className="page-title mb-1">{t('title')}</h1>

        {children.length === 0 && (
          <div className="card p-6">
            <p className="text-sm text-ink-muted">{t('noResults')}</p>
          </div>
        )}

        <div className="space-y-3">
          {children.map(c => (
            <Link key={c.profile.learner_id} href={`/parent/results/${c.profile.learner_id}`} className="card p-5 block hover:shadow-md transition-shadow">
              <p className="text-xs uppercase tracking-wider text-ink-faint">{c.institution.name}</p>
              <p className="text-lg font-semibold text-ink">{c.profile.first_name} {c.profile.last_name}</p>
              <p className="text-sm text-ink-muted">{c.profile.programme_name}{c.profile.current_level ? ` · ${t('level', { level: c.profile.current_level })}` : ''}</p>
              <p className="text-sm text-ink mt-2">
                {t('cgpa')} <b>{c.totals.cgpa !== null ? c.totals.cgpa.toFixed(2) : t('notAvailable')}</b>
                {' · '}{Math.round(c.totals.credits_earned)} {t('credits')}
              </p>
            </Link>
          ))}
        </div>

        {(payload?.unavailable_count ?? 0) > 0 && (
          <p className="text-xs text-ink-muted mt-4">{t('unavailableNote', { count: payload?.unavailable_count ?? 0 })}</p>
        )}
      </div>
    </div>
  )
}