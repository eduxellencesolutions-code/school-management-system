import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations, getLocale } from 'next-intl/server'
import { Lock, AlertTriangle } from 'lucide-react'
import LockResultsButton from '@/components/reports/LockResultsButton'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export default async function LockResultsPage() {
  const t = await getTranslations('lockPage')
  const tr = await getTranslations('reportsPage')
  const locale = await getLocale()
  const dateLocale = locale === 'en' ? 'en-NG' : locale

  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('*, organization:organizations!users_organization_id_fkey(*)')
    .eq('id', authUser.id)
    .single()

  const orgId = user?.organization_id

  if (!orgId) redirect('/dashboard') // solo teachers don't have this feature

  // Check permission instead of a hard role check
  const { data: canLockResults } = await supabase.rpc('has_permission', {
    p_user_id: authUser.id,
    p_permission_key: 'results.lock'
  })
  if (user?.role !== 'admin' && !canLockResults) redirect('/dashboard')

  const { data: classes } = await supabase
    .from('groups')
    .select('id, name')
    .eq('organization_id', orgId)
    .eq('type', 'class')
    .eq('is_active', true)
    .order('name')

  // For each class, find its most recent broadsheet
  const classSummaries = await Promise.all(
    (classes ?? []).map(async (cls) => {
      const { data: report } = await supabase
        .from('reports')
        .select('id, report_status, locked, locked_at, session_id, term_id')
        .eq('group_id', cls.id)
        .eq('type', 'broadsheet')
        .eq('deleted', false)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      return { class: cls, report }
    })
  )

  const statusLabel = (s: string) => (tr.has(`reportStatus.${s}`) ? tr(`reportStatus.${s}`) : s)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>

      <div className="grid gap-4">
        {classSummaries.length === 0 && (
          <div className="card p-8 text-center text-sm text-ink-muted">{t('none')}</div>
        )}

        {classSummaries.map(({ class: cls, report }) => (
          <div key={cls.id} className="card p-5 flex items-center justify-between">
            <div>
              <p className="font-semibold text-sm text-ink">{cls.name}</p>
              {!report && (
                <p className="text-xs text-ink-faint mt-1">{t('noBroadsheet')}</p>
              )}
              {report && (
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className={`badge text-[10px] ${
                      report.locked ? 'badge-green' : report.report_status === 'published' ? 'badge-blue' : 'badge-gray'
                    }`}
                  >
                    {report.locked ? t('locked') : statusLabel(report.report_status)}
                  </span>
                  {report.locked && report.locked_at && (
                    <span className="text-[10px] text-ink-faint">
                      {t('lockedOn', { date: new Date(report.locked_at).toLocaleDateString(dateLocale) })}
                    </span>
                  )}
                </div>
              )}
            </div>

            {report && !report.locked && report.report_status === 'published' && (
              <LockResultsButton
                groupId={cls.id}
                sessionId={report.session_id}
                termId={report.term_id}
              />
            )}

            {report && report.locked && (
              <div className="flex items-center gap-1.5 text-green-600 text-xs font-medium">
                <Lock size={13} /> {t('finalized')}
              </div>
            )}

            {report && !report.locked && report.report_status !== 'published' && (
              <div className="flex items-center gap-1.5 text-amber-600 text-xs font-medium">
                <AlertTriangle size={13} /> {t('notPublished')}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}