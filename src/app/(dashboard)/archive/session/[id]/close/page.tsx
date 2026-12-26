import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { Badge, fmtDate, termBadges } from '@/components/archive/ui'
import { closeSessionAction } from '../../../actions'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

const ERRORS: Record<string, string> = {
  confirm: 'Please tick the confirmation box to close this session.',
  open_terms: 'Every term in this session must be closed first.',
  failed: 'The session could not be closed. Please try again.',
}

export default async function CloseSessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params
  const sp = await searchParams
  const err = Array.isArray(sp.error) ? sp.error[0] : sp.error
  const { supabase } = await requireSolo()

  const { data: overview } = await archiveRpc(supabase, 'solo_archive_overview')
  const session = (overview?.sessions ?? []).find((s: any) => s.id === id)
  if (!session) notFound()
  if (session.status === 'closed' || session.status === 'archived') redirect('/archive')
  const terms: any[] = session.terms ?? []
  const openTerms = terms.filter((t: any) => t.status !== 'closed' && t.status !== 'archived')

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Academic Records Archive</Link>
      <div>
        <h1 className="page-title">Close academic session: {session.name}</h1>
        <p className="page-subtitle">All terms, students and results stay preserved. You can then start a new session.</p>
      </div>

      {err && ERRORS[err] && <p className="text-sm text-red-600">{ERRORS[err]}</p>}

      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-2">Terms in this session</h2>
        <ul className="divide-y divide-surface-100">
          {terms.map((t: any) => (
            <li key={t.id} className="py-2 flex items-center justify-between text-sm">
              <span className="text-ink">{t.name}</span>
              <span className="flex items-center gap-2">
                {termBadges(t).map(b => <Badge key={b.label} tone={b.tone}>{b.label}</Badge>)}
                <span className="text-xs text-ink-muted">{t.closed_at ? `Closed ${fmtDate(t.closed_at)}` : ''}</span>
              </span>
            </li>
          ))}
          {terms.length === 0 && <li className="py-2 text-sm text-ink-faint">This session has no terms.</li>}
        </ul>
      </div>

      {openTerms.length > 0 ? (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Close these terms first: {openTerms.map((t: any) => t.name).join(', ')}.
          <div className="mt-2 flex flex-wrap gap-3">
            {openTerms.map((t: any) => (
              <Link key={t.id} href={`/archive/term/${t.id}/close`} className="underline">Close {t.name}</Link>
            ))}
          </div>
        </div>
      ) : (
        <form action={closeSessionAction} className="card p-5 flex flex-col gap-3">
          <input type="hidden" name="session_id" value={id} />
          <div className="flex flex-col gap-1">
            <label className="text-xs text-ink-faint" htmlFor="reason">Note (optional)</label>
            <textarea id="reason" name="reason" rows={2} className="input" />
          </div>
          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" name="confirm" className="mt-1" />
            <span>I confirm that I want to close this academic session. It will no longer be the active session and its records will be kept in the archive.</span>
          </label>
          <div className="flex items-center justify-end gap-3">
            <Link href="/archive" className="text-sm text-ink-muted hover:underline">Cancel</Link>
            <button type="submit" className="btn-primary btn-sm btn">Close academic session</button>
          </div>
        </form>
      )}
    </div>
  )
}