import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Download } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { fmtDate } from '@/components/archive/ui'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function StudentHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const tx = await getTx('auto.dashboardArchiveStudentIdPage')
  const { id } = await params
  const { supabase } = await requireSolo()
  const { data, error } = await archiveRpc(supabase, 'solo_student_history', { p_learner_id: id })
  if (error || !data) notFound()
  const learner = data.learner
  const history: any[] = data.history ?? []
  const promotions: any[] = data.promotions ?? []
  const reports: any[] = data.reports ?? []

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tx('academicRecordsArchive')}</Link>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{learner.name}</h1>
          <p className="page-subtitle">
            {learner.admission_number ? `Admission no. ${learner.admission_number} \u00b7 ` : ''}
            {tx('currentClass')} {learner.current_class ?? '-'} {learner.active ? '' : '\u00b7 not currently active'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 justify-end">
          <Link href={`/archive/student/${id}/print`} className="btn-secondary btn-sm btn">{tx('printHistory')}</Link>
          <a href={`/archive/student/${id}/export`} className="btn-secondary btn-sm btn"><Download size={13} /> {tx('csvExcel')}</a>
        </div>
      </div>

      <h2 className="font-semibold text-ink">{tx('academicHistory')}</h2>
      {history.map((h: any) => (
        <div key={`${h.term_id}-${h.class_id}`} className="card p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Link href={`/archive/term/${h.term_id}`} className="font-medium text-sm text-ink hover:underline">{h.session} / {h.term}</Link>
              <p className="text-xs text-ink-muted">{tx('class')} {h.class}</p>
            </div>
            <div className="text-right text-xs text-ink-muted">
              <p>{tx('total')} {h.total} {tx('average')} {h.average}</p>
              <p>{h.position ? `Position ${h.position} of ${h.class_size}` : ''}</p>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {(h.subjects ?? []).map((s: any) => (
              <span key={s.subject_id} className="text-xs rounded border border-surface-200 px-2 py-1">
                {s.subject}: {s.total}{s.grade ? ` (${s.grade})` : ''}
              </span>
            ))}
          </div>
        </div>
      ))}
      {history.length === 0 && <p className="text-sm text-ink-faint">{tx('noRecordedResultsYet')}</p>}

      <h2 className="font-semibold text-ink">{tx('promotionHistory')}</h2>
      <div className="card p-4">
        <ul className="flex flex-col gap-1 text-sm">
          {promotions.map((p: any, i: number) => (
            <li key={i} className="flex items-center justify-between">
              <span>{p.session}: {p.class} - {p.status}{p.promoted_to ? ` to ${p.promoted_to}` : ''}</span>
              <span className="text-xs text-ink-muted">{p.average != null ? `Average ${p.average}` : ''}</span>
            </li>
          ))}
          {promotions.length === 0 && <li className="text-ink-faint">{tx('noPromotionDecisionsRecorded')}</li>}
        </ul>
      </div>

      <h2 className="font-semibold text-ink">{tx('generatedReports')}</h2>
      <div className="card p-4">
        <ul className="flex flex-col gap-1 text-sm">
          {reports.map((r: any) => (
            <li key={r.id} className="flex items-center justify-between">
              <Link href={`/reports/${r.id}`} className="hover:underline">{String(r.type).replace('_', ' ')}</Link>
              <span className="text-xs text-ink-muted">{fmtDate(r.created_at)}</span>
            </li>
          ))}
          {reports.length === 0 && <li className="text-ink-faint">{tx('noIndividualReportsForThis')}</li>}
        </ul>
      </div>
    </div>
  )
}