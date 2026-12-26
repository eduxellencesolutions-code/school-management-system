import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, AlertTriangle } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { ReadinessRow, fmtDate } from '@/components/archive/ui'
import { closeTermAction } from '../../../actions'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

const ERRORS: Record<string, string> = {
  confirm: 'Please tick the confirmation box to close this term.',
  reason: 'Some records are incomplete. Please explain why you are closing the term anyway.',
  failed: 'The term could not be closed. Please try again.',
}

export default async function CloseTermPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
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
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Academic Records Archive</Link>
      <div>
        <h1 className="page-title">Close and archive: {archive.term.name}</h1>
        <p className="page-subtitle">{archive.term.session}. Review the term's records before closing it.</p>
      </div>

      {err && ERRORS[err] && <p className="text-sm text-red-600">{ERRORS[err]}</p>}

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-2">Readiness checklist {readiness?.percent != null ? `(${readiness.percent}% complete)` : ''}</h2>
        <ul className="divide-y divide-surface-100">
          {items.map((it: any) => <ReadinessRow key={it.key} item={it} />)}
        </ul>
        {items.length === 0 && <p className="text-sm text-ink-faint">Nothing to check yet.</p>}
      </div>

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-2">Closure summary</h2>
        <dl className="grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-ink-muted">Academic session</dt><dd>{archive.term.session}</dd>
          <dt className="text-ink-muted">Term</dt><dd>{archive.term.name}</dd>
          <dt className="text-ink-muted">Classes</dt><dd>{(summary.classes ?? []).map((c: any) => c.class).join(', ') || '-'}</dd>
          <dt className="text-ink-muted">Students</dt><dd>{summary.students ?? 0}</dd>
          <dt className="text-ink-muted">Subjects</dt><dd>{summary.subjects ?? 0}</dd>
          <dt className="text-ink-muted">Result completion</dt><dd>{readiness?.percent != null ? `${readiness.percent}%` : '-'}</dd>
          <dt className="text-ink-muted">Report cards generated</dt><dd>{summary.reports ?? 0}</dd>
          <dt className="text-ink-muted">Date of closure</dt><dd>{fmtDate(new Date().toISOString())}</dd>
        </dl>
      </div>

      {!ready && (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 flex gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <p>Some student results are incomplete. Please review the outstanding records before archiving this term. You can still close it, but your reason will be kept with the archive and the incomplete status will be preserved.</p>
        </div>
      )}

      <form action={closeTermAction} className="card p-5 flex flex-col gap-3">
        <input type="hidden" name="term_id" value={id} />
        {!ready && (
          <div className="flex flex-col gap-1">
            <label className="text-xs text-ink-faint" htmlFor="reason">Reason for closing with incomplete records</label>
            <textarea id="reason" name="reason" required rows={3} className="input" />
          </div>
        )}
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="confirm" className="mt-1" />
          <span>I confirm that I want to close this term. Its results will be frozen and can only be changed through an approved correction.</span>
        </label>
        <div className="flex items-center justify-end gap-3">
          <Link href="/archive" className="text-sm text-ink-muted hover:underline">Cancel</Link>
          <button type="submit" className="btn-primary btn-sm btn">Close and archive term</button>
        </div>
      </form>
    </div>
  )
}