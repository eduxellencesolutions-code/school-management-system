import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, AlertTriangle } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { ReadinessRow, fmtDate } from '@/components/archive/ui'
import { closeTermAction } from '../../../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

const buildERRORS = (tx: (key: any) => string): Record<string, string> => ({
  confirm: tx('pleaseTickTheConfirmationBox'),
  reason: tx('someRecordsAreIncompletePlease'),
  failed: tx('theTermCouldNotBe'),
})

export default async function CloseTermPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const tx = await getTx('auto.dashboardArchiveTermIdClosePage')
  const ERRORS = buildERRORS(tx)
  const { id } = await params
  const sp = await searchParams
  const err = Array.isArray(sp.error) ? sp.error[0] : sp.error
  const { supabase } = await requireSolo()

  const { data: archive, error } = await archiveRpc(supabase, 'solo_archive_term', { p_term_id: id })
  if (error || !archive) notFound()
  if (archive.archived) redirect(`/archive/term/${id}`)
  const { data: readiness } = await archiveRpc(supabase, 'solo_get_term_readiness', { p_term_id: id })
  const items: any[] = readiness?.items ?? []
  const summary = readiness?.summary ?? {}
  const ready = Boolean(readiness?.ready)

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tx('academicRecordsArchive')}</Link>
      <div>
        <h1 className="page-title">{tx('closeAndArchive')} {archive.term.name}</h1>
        <p className="page-subtitle">{archive.term.session}{tx('reviewTheTermSRecords')}</p>
      </div>

      {err && ERRORS[err] && <p className="text-sm text-red-600">{ERRORS[err]}</p>}

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-2">{tx('readinessChecklist')} {readiness?.percent != null ? `(${readiness.percent}% complete)` : ''}</h2>
        <ul className="divide-y divide-surface-100">
          {items.map((it: any) => <ReadinessRow key={it.key} item={it} />)}
        </ul>
        {items.length === 0 && <p className="text-sm text-ink-faint">{tx('nothingToCheckYet')}</p>}
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-2">{tx('closureSummary')}</h2>
        <dl className="grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-ink-muted">{tx('academicSession')}</dt><dd>{archive.term.session}</dd>
          <dt className="text-ink-muted">{tx('term')}</dt><dd>{archive.term.name}</dd>
          <dt className="text-ink-muted">{tx('classes')}</dt><dd>{(summary.classes ?? []).map((c: any) => c.class).join(', ') || '-'}</dd>
          <dt className="text-ink-muted">{tx('students')}</dt><dd>{summary.students ?? 0}</dd>
          <dt className="text-ink-muted">{tx('subjects')}</dt><dd>{summary.subjects ?? 0}</dd>
          <dt className="text-ink-muted">{tx('resultCompletion')}</dt><dd>{readiness?.percent != null ? `${readiness.percent}%` : '-'}</dd>
          <dt className="text-ink-muted">{tx('reportCardsGenerated')}</dt><dd>{summary.reports ?? 0}</dd>
          <dt className="text-ink-muted">{tx('dateOfClosure')}</dt><dd>{fmtDate(new Date().toISOString())}</dd>
        </dl>
      </div>

      {!ready && (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 flex gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <p>{tx('someStudentResultsAreIncomplete')}</p>
        </div>
      )}

      <form action={closeTermAction} className="card p-5 flex flex-col gap-3">
        <input type="hidden" name="term_id" value={id} />
        {!ready && (
          <div className="flex flex-col gap-1">
            <label className="text-xs text-ink-faint" htmlFor="reason">{tx('reasonForClosingWithIncomplete')}</label>
            <textarea id="reason" name="reason" required rows={3} className="input" />
          </div>
        )}
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="confirm" className="mt-1" />
          <span>{tx('iConfirmThatIWant')}</span>
        </label>
        <div className="flex items-center justify-end gap-3">
          <Link href="/archive" className="text-sm text-ink-muted hover:underline">{tx('cancel')}</Link>
          <button type="submit" className="btn-primary btn-sm btn">{tx('closeAndArchiveTerm')}</button>
        </div>
      </form>
    </div>
  )
}