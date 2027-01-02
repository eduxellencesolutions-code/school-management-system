import Link from 'next/link'
import { Archive, Search } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { Badge, fmtDate, termBadges } from '@/components/archive/ui'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

export default async function ArchivePage({ searchParams }: { searchParams: Promise<SP> }) {
  const t = await getTranslations('archive')
  const sp = await searchParams
  const one = (k: string): string => {
    const v = sp[k]
    return (Array.isArray(v) ? v[0] : v) ?? ''
  }
  const { supabase } = await requireSolo()

  const q = one('q').trim()
  const sessionId = one('session')
  const termId = one('term')
  const classId = one('class')
  const subject = one('subject').trim()
  const exceptions = one('exceptions') === '1'

  const { data: overview } = await archiveRpc(supabase, 'solo_archive_overview')
  const { data: ctx } = await archiveRpc(supabase, 'solo_new_session_context')
  const { data: exportData } = await archiveRpc(supabase, 'solo_export_history')
  const sessions: any[] = overview?.sessions ?? []
  const pendingRollover: any[] = ctx?.sessions ?? []
  const exportsList: any[] = exportData?.exports ?? []
  const allTerms: any[] = sessions.flatMap((s: any) => (s.terms ?? []).map((term: any) => ({ ...term, session_name: s.name })))
  const classMap = new Map<string, string>()
  for (const tm of allTerms) for (const c of tm.classes ?? []) classMap.set(c.class_id, c.class)

  const searching = Boolean(q || sessionId || termId || classId || subject || exceptions)
  let results: any[] = []
  if (searching) {
    const res = await archiveRpc(supabase, 'solo_archive_search', {
      p_query: q || null,
      p_session_id: sessionId || null,
      p_term_id: termId || null,
      p_class_id: classId || null,
      p_subject: subject || null,
      p_only_exceptions: exceptions,
      p_limit: 100,
    })
    results = res.data?.students ?? []
  }

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <div>
        <h1 className="page-title flex items-center gap-2"><Archive size={20} /> {t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
        {one('session_closed') === '1' && (
          <p className="mt-2 text-sm text-green-700">{t('sessionClosed')}</p>
        )}
        {one('new_session') === '1' && (
          <p className="mt-2 text-sm text-green-700">{t('newSessionReady')}</p>
        )}
      </div>

      {pendingRollover.length > 0 && (
        <div className="rounded border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 flex items-center justify-between gap-3">
          <p>{pendingRollover[0].name} {t('isClosedStartNext')}</p>
          <Link href={`/archive/new-session?from=${pendingRollover[0].id}`} className="btn-primary btn-sm btn whitespace-nowrap">{t('startNewSession')}</Link>
        </div>
      )}

      <form method="get" className="card p-4 grid gap-3 md:grid-cols-6">
        <div className="md:col-span-2 flex flex-col gap-1">
          <label className="text-xs text-ink-faint">{t('studentNameOrAdm')}</label>
          <input name="q" defaultValue={q} placeholder={t('searchStudentsPh')} className="input input-sm" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-faint">{t('session')}</label>
          <select name="session" defaultValue={sessionId} className="input input-sm">
            <option value="">{t('all')}</option>
            {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-faint">{t('term')}</label>
          <select name="term" defaultValue={termId} className="input input-sm">
            <option value="">{t('all')}</option>
            {allTerms.map((tm: any) => <option key={tm.id} value={tm.id}>{tm.session_name} - {tm.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-faint">{t('class')}</label>
          <select name="class" defaultValue={classId} className="input input-sm">
            <option value="">{t('all')}</option>
            {Array.from(classMap.entries()).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-faint">{t('subject')}</label>
          <input name="subject" defaultValue={subject} placeholder={t('subjectPh')} className="input input-sm" />
        </div>
        <label className="md:col-span-3 flex items-center gap-2 text-xs text-ink-muted">
          <input type="checkbox" name="exceptions" value="1" defaultChecked={exceptions} />
          {t('onlyIncomplete')}
        </label>
        <div className="md:col-span-3 flex items-center justify-end gap-3">
          {searching && <Link href="/archive" className="text-xs text-ink-muted hover:underline">{t('clear')}</Link>}
          <button type="submit" className="btn-primary btn-sm btn"><Search size={13} /> {t('search')}</button>
        </div>
      </form>

      {searching ? (
        <div className="flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">{t('studentFound', { n: results.length })}</h2>
          {results.map((s: any) => (
            <div key={s.learner_id} className="card p-4">
              <div className="flex items-center justify-between gap-3">
                <Link href={`/archive/student/${s.learner_id}`} className="font-medium text-sm text-ink hover:underline">{s.name}</Link>
                <span className="text-xs text-ink-muted">{s.admission_number ? `${t('admPrefix')} ${s.admission_number}` : ''} {s.active ? '' : t('notActive')}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(s.results ?? []).map((r: any, i: number) => (
                  <Link key={`${r.term_id}-${r.class_id}-${i}`} href={`/archive/term/${r.term_id}`}
                        className="text-xs rounded border border-surface-200 px-2 py-1 hover:bg-surface-50">
                    {r.session} / {r.term} / {r.class}{r.had_exceptions ? t('incompleteSuffix') : ''}
                  </Link>
                ))}
                {(s.results ?? []).length === 0 && <span className="text-xs text-ink-faint">{t('noResultsYet')}</span>}
              </div>
            </div>
          ))}
          {results.length === 0 && <p className="text-sm text-ink-faint text-center py-6">{t('noMatching')}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {sessions.map((s: any) => {
            const terms: any[] = s.terms ?? []
            const sessionClosed = s.status === 'closed' || s.status === 'archived'
            const allClosed = terms.length > 0 && terms.every((tm: any) => tm.status === 'closed' || tm.status === 'archived')
            return (
              <section key={s.id} className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-ink flex items-center gap-2">
                    {s.name}
                    <Badge tone={sessionClosed ? 'gray' : 'green'}>{sessionClosed ? t('sessionClosedBadge') : t('sessionActiveBadge')}</Badge>
                  </h2>
                  {!sessionClosed && (allClosed
                    ? <Link href={`/archive/session/${s.id}/close`} className="text-xs text-brand-600 hover:underline">{t('closeSession')}</Link>
                    : <span className="text-xs text-ink-faint">{t('closeEveryTerm')}</span>)}
                  {sessionClosed && <span className="text-xs text-ink-faint">{t('closedOn', { date: fmtDate(s.closed_at) })}</span>}
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {terms.map((tm: any) => {
                    const closed = tm.status === 'closed' || tm.status === 'archived'
                    return (
                      <div key={tm.id} className="card p-4 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-sm text-ink">{tm.name}</p>
                          <div className="flex flex-wrap gap-1 justify-end">
                            {termBadges(tm).map(b => <Badge key={b.label} tone={b.tone}>{b.label}</Badge>)}
                          </div>
                        </div>
                        <p className="text-xs text-ink-muted">
                          {t('studentsAndReports', { students: tm.students ?? 0, reports: tm.reports ?? 0 })}
                          {tm.readiness_percent != null ? ` ${t('readinessPct', { pct: tm.readiness_percent })}` : ''}
                        </p>
                        {closed && <p className="text-xs text-ink-muted">{t('closedOn', { date: fmtDate(tm.closed_at) })}</p>}
                        {tm.had_exceptions && tm.exception_reason && (
                          <p className="text-xs text-amber-700">{t('closedWithIncomplete')} {tm.exception_reason}</p>
                        )}
                        <div className="flex flex-wrap gap-3 pt-1 text-xs">
                          {closed ? (
                            <>
                              <Link href={`/archive/term/${tm.id}`} className="text-brand-600 hover:underline">{t('viewArchive')}</Link>
                              <Link href={`/archive/term/${tm.id}/print`} className="text-brand-600 hover:underline">{t('resultSheet')}</Link>
                            </>
                          ) : (
                            <>
                              <Link href="/scores" className="text-brand-600 hover:underline">{t('continueWork')}</Link>
                              <Link href="/reports" className="text-brand-600 hover:underline">{t('reviewResults')}</Link>
                              <Link href={`/archive/term/${tm.id}/close`} className="text-brand-600 hover:underline">{t('closeAndArchive')}</Link>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {terms.length === 0 && <p className="text-sm text-ink-faint">{t('noTermsInSession')}</p>}
                </div>
              </section>
            )
          })}
          {sessions.length === 0 && (
            <p className="text-sm text-ink-faint text-center py-8">
              {t('noSessionsYet')} <Link href="/settings/academic" className="underline">{t('academicPeriods')}</Link>.
            </p>
          )}

          {exportsList.length > 0 && (
            <div className="card p-4">
              <h2 className="font-semibold text-sm text-ink mb-2">{t('recentExports')}</h2>
              <ul className="flex flex-col gap-1 text-xs text-ink-muted">
                {exportsList.map((e: any) => (
                  <li key={e.id}>
                    {fmtDate(e.created_at)}: {String(e.kind).replace(/_/g, ' ')} ({e.format === 'csv' ? 'CSV' : 'print'})
                    {e.term ? ` · ${e.term}` : ''}{e.learner ? ` · ${e.learner}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}