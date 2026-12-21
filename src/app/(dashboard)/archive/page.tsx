import Link from 'next/link'
import { Archive, Search } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { Badge, fmtDate, termBadges } from '@/components/archive/ui'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

export default async function ArchivePage({ searchParams }: { searchParams: Promise<SP> }) {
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
  const allTerms: any[] = sessions.flatMap((s: any) => (s.terms ?? []).map((t: any) => ({ ...t, session_name: s.name })))
  const classMap = new Map<string, string>()
  for (const t of allTerms) for (const c of t.classes ?? []) classMap.set(c.class_id, c.class)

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
        <h1 className="page-title flex items-center gap-2"><Archive size={20} /> Academic Records Archive</h1>
        <p className="page-subtitle">Every session, term, class and student result you have recorded, kept safe and searchable.</p>
        {one('session_closed') === '1' && (
          <p className="mt-2 text-sm text-green-700">The academic session was closed and its records were preserved.</p>
        )}
        {one('new_session') === '1' && (
          <p className="mt-2 text-sm text-green-700">Your new academic session is ready. Previous classes and results are preserved in the archive.</p>
        )}
      </div>

      {pendingRollover.length > 0 && (
        <div className="rounded border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 flex items-center justify-between gap-3">
          <p>{pendingRollover[0].name} is closed. Start the next academic session and decide which students move up.</p>
          <Link href={`/archive/new-session?from=${pendingRollover[0].id}`} className="btn-primary btn-sm btn whitespace-nowrap">Start new session</Link>
        </div>
      )}

      <form method="get" className="card p-4 grid gap-3 md:grid-cols-6">
        <div className="md:col-span-2 flex flex-col gap-1">
          <label className="text-xs text-ink-faint">Student name or admission number</label>
          <input name="q" defaultValue={q} placeholder="Search students" className="input input-sm" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-faint">Session</label>
          <select name="session" defaultValue={sessionId} className="input input-sm">
            <option value="">All</option>
            {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-faint">Term</label>
          <select name="term" defaultValue={termId} className="input input-sm">
            <option value="">All</option>
            {allTerms.map((t: any) => <option key={t.id} value={t.id}>{t.session_name} - {t.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-faint">Class</label>
          <select name="class" defaultValue={classId} className="input input-sm">
            <option value="">All</option>
            {Array.from(classMap.entries()).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-faint">Subject</label>
          <input name="subject" defaultValue={subject} placeholder="e.g. Mathematics" className="input input-sm" />
        </div>
        <label className="md:col-span-3 flex items-center gap-2 text-xs text-ink-muted">
          <input type="checkbox" name="exceptions" value="1" defaultChecked={exceptions} />
          Only terms that were closed with incomplete records
        </label>
        <div className="md:col-span-3 flex items-center justify-end gap-3">
          {searching && <Link href="/archive" className="text-xs text-ink-muted hover:underline">Clear</Link>}
          <button type="submit" className="btn-primary btn-sm btn"><Search size={13} /> Search</button>
        </div>
      </form>

      {searching ? (
        <div className="flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">{results.length} student(s) found</h2>
          {results.map((s: any) => (
            <div key={s.learner_id} className="card p-4">
              <div className="flex items-center justify-between gap-3">
                <Link href={`/archive/student/${s.learner_id}`} className="font-medium text-sm text-ink hover:underline">{s.name}</Link>
                <span className="text-xs text-ink-muted">{s.admission_number ? `Adm. ${s.admission_number}` : ''} {s.active ? '' : '(not active)'}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(s.results ?? []).map((r: any, i: number) => (
                  <Link key={`${r.term_id}-${r.class_id}-${i}`} href={`/archive/term/${r.term_id}`}
                        className="text-xs rounded border border-surface-200 px-2 py-1 hover:bg-surface-50">
                    {r.session} / {r.term} / {r.class}{r.had_exceptions ? ' (incomplete)' : ''}
                  </Link>
                ))}
                {(s.results ?? []).length === 0 && <span className="text-xs text-ink-faint">No recorded results yet</span>}
              </div>
            </div>
          ))}
          {results.length === 0 && <p className="text-sm text-ink-faint text-center py-6">No matching students or results.</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {sessions.map((s: any) => {
            const terms: any[] = s.terms ?? []
            const sessionClosed = s.status === 'closed' || s.status === 'archived'
            const allClosed = terms.length > 0 && terms.every((t: any) => t.status === 'closed' || t.status === 'archived')
            return (
              <section key={s.id} className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-ink flex items-center gap-2">
                    {s.name}
                    <Badge tone={sessionClosed ? 'gray' : 'green'}>{sessionClosed ? 'Session closed' : 'Session active'}</Badge>
                  </h2>
                  {!sessionClosed && (allClosed
                    ? <Link href={`/archive/session/${s.id}/close`} className="text-xs text-brand-600 hover:underline">Close academic session</Link>
                    : <span className="text-xs text-ink-faint">Close every term to close this session</span>)}
                  {sessionClosed && <span className="text-xs text-ink-faint">Closed {fmtDate(s.closed_at)}</span>}
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {terms.map((t: any) => {
                    const closed = t.status === 'closed' || t.status === 'archived'
                    return (
                      <div key={t.id} className="card p-4 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-sm text-ink">{t.name}</p>
                          <div className="flex flex-wrap gap-1 justify-end">
                            {termBadges(t).map(b => <Badge key={b.label} tone={b.tone}>{b.label}</Badge>)}
                          </div>
                        </div>
                        <p className="text-xs text-ink-muted">
                          {t.students ?? 0} student(s) &middot; {t.reports ?? 0} report(s)
                          {t.readiness_percent != null ? ` \u00b7 ${t.readiness_percent}% complete` : ''}
                        </p>
                        {closed && <p className="text-xs text-ink-muted">Closed {fmtDate(t.closed_at)}</p>}
                        {t.had_exceptions && t.exception_reason && (
                          <p className="text-xs text-amber-700">Closed with incomplete records: {t.exception_reason}</p>
                        )}
                        <div className="flex flex-wrap gap-3 pt-1 text-xs">
                          {closed ? (
                            <>
                              <Link href={`/archive/term/${t.id}`} className="text-brand-600 hover:underline">View archive</Link>
                              <Link href={`/archive/term/${t.id}/print`} className="text-brand-600 hover:underline">Result sheet</Link>
                            </>
                          ) : (
                            <>
                              <Link href="/scores" className="text-brand-600 hover:underline">Continue academic work</Link>
                              <Link href="/reports" className="text-brand-600 hover:underline">Review results</Link>
                              <Link href={`/archive/term/${t.id}/close`} className="text-brand-600 hover:underline">Close and archive</Link>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {terms.length === 0 && <p className="text-sm text-ink-faint">No terms in this session yet.</p>}
                </div>
              </section>
            )
          })}
          {sessions.length === 0 && (
            <p className="text-sm text-ink-faint text-center py-8">
              No sessions yet. Create one in <Link href="/settings/academic" className="underline">Academic Periods</Link>.
            </p>
          )}

          {exportsList.length > 0 && (
            <div className="card p-4">
              <h2 className="font-semibold text-sm text-ink mb-2">Recent exports</h2>
              <ul className="flex flex-col gap-1 text-xs text-ink-muted">
                {exportsList.map((e: any) => (
                  <li key={e.id}>
                    {fmtDate(e.created_at)}: {String(e.kind).replace(/_/g, ' ')} ({e.format === 'csv' ? 'CSV' : 'print'})
                    {e.term ? ` \u00b7 ${e.term}` : ''}{e.learner ? ` \u00b7 ${e.learner}` : ''}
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