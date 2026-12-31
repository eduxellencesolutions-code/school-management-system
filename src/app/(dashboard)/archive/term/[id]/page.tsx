import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Download, Printer } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { Badge, fmtDate, termBadges } from '@/components/archive/ui'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

export default async function ArchivedTermPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const tx = await getTx('auto.dashboardArchiveTermIdPage')
  const { id } = await params
  const sp = await searchParams
  const { supabase } = await requireSolo()

  const { data, error } = await archiveRpc(supabase, 'solo_archive_term', { p_term_id: id })
  if (error || !data) notFound()
  const { data: corr } = await archiveRpc(supabase, 'solo_term_corrections', { p_term_id: id })
  const term = data.term
  const closure = data.closure
  const classes: any[] = data.classes ?? []
  const reports: any[] = data.reports ?? []
  const corrections: any[] = corr?.corrections ?? []
  const lastCorrection = corrections.length ? new Date(corrections[0].corrected_at).getTime() : 0
  const closedFlag = sp.closed === '1'

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tx('academicRecordsArchive')}</Link>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            {term.session} / {term.name}
            {termBadges({ status: term.status, had_exceptions: closure?.had_exceptions }).map(b => <Badge key={b.label} tone={b.tone}>{b.label}</Badge>)}
            {corrections.length > 0 && <Badge tone="amber">{tx('corrected')}</Badge>}
          </h1>
          <p className="page-subtitle">
            {fmtDate(term.start_date)} {tx('to')} {fmtDate(term.end_date)}
            {closure ? ` \u00b7 closed ${fmtDate(closure.closed_at)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 justify-end">
          <Link href={`/archive/term/${id}/print`} className="btn-secondary btn-sm btn"><Printer size={13} /> {tx('resultSheet')}</Link>
          <a href={`/archive/term/${id}/export`} className="btn-secondary btn-sm btn"><Download size={13} /> {tx('csvExcel')}</a>
          {data.archived && <Link href={`/archive/term/${id}/correct`} className="btn-secondary btn-sm btn">{tx('correctAScore')}</Link>}
        </div>
      </div>

      {closedFlag && (
        <p className="text-sm text-green-700">{tx('thisTermIsClosedAnd')}</p>
      )}

      {closure?.had_exceptions && (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">{tx('closedWithIncompleteRecords')}</p>
          <p>{tx('reasonGiven')} {closure.exception_reason}</p>
        </div>
      )}

      {classes.map((c: any) => (
        <div key={c.class_id} className="card overflow-hidden">
          <div className="card-header"><h2 className="font-semibold text-sm text-ink">{c.class}</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-muted border-b border-surface-100">
                  <th className="px-4 py-2">{tx('pos')}</th>
                  <th className="px-4 py-2">{tx('student')}</th>
                  <th className="px-4 py-2">{tx('subjects')}</th>
                  <th className="px-4 py-2 text-right">{tx('total')}</th>
                  <th className="px-4 py-2 text-right">{tx('average')}</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {(c.students ?? []).map((s: any) => (
                  <tr key={s.learner_id} className="border-b border-surface-50 align-top">
                    <td className="px-4 py-2">{s.position}</td>
                    <td className="px-4 py-2">
                      <Link href={`/archive/student/${s.learner_id}`} className="hover:underline">{s.name}</Link>
                      {s.admission_number && <span className="block text-xs text-ink-faint">{s.admission_number}</span>}
                    </td>
                    <td className="px-4 py-2 text-xs text-ink-muted">
                      {(s.subjects ?? []).map((x: any) => `${x.subject} ${x.total}${x.grade ? ` (${x.grade})` : ''}`).join(' \u00b7 ')}
                    </td>
                    <td className="px-4 py-2 text-right">{s.total}</td>
                    <td className="px-4 py-2 text-right">{s.average}</td>
                    <td className="px-4 py-2 text-right text-xs whitespace-nowrap">
                      <Link href={`/archive/student/${s.learner_id}/print?term=${id}`} className="text-brand-600 hover:underline">{tx('reportCard')}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {classes.length === 0 && <p className="text-sm text-ink-faint text-center py-6">{tx('noScoresWereRecordedIn')}</p>}

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-2">{tx('reportCardsAndBroadsheets')}</h2>
        <ul className="flex flex-col gap-1 text-sm">
          {reports.map((r: any) => {
            const outdated = lastCorrection > 0 && new Date(r.created_at).getTime() < lastCorrection
            return (
              <li key={r.id} className="flex items-center justify-between gap-3">
                <Link href={`/reports/${r.id}`} className="hover:underline">{r.class ?? tx('class')} - {String(r.type).replace('_', ' ')}</Link>
                <span className="text-xs text-ink-muted">
                  {r.locked ? tx('lockedOriginal') : tx('notLocked')} &middot; {fmtDate(r.created_at)}
                  {outdated ? ' \u00b7 generated before a later correction, generate a new one' : ''}
                </span>
              </li>
            )
          })}
          {reports.length === 0 && <li className="text-ink-faint">{tx('noReportCardsWereGenerated')}</li>}
        </ul>
      </div>

      {corrections.length > 0 && (
        <div className="card p-5">
          <h2 className="font-semibold text-sm text-ink mb-2">{tx('correctionsAfterClosure')}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {corrections.map((c: any) => (
              <li key={c.id}>
                <span className="font-medium">{c.learner}</span>: {c.subject} ({c.component}{tx('changedFrom')} {c.original_score} {tx('to')} {c.corrected_score}
                <span className="block text-xs text-ink-muted">{tx('revision')} {c.revision} &middot; {fmtDate(c.corrected_at)} {tx('reason')} {c.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}