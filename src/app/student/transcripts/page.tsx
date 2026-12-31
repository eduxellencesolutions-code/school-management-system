// FILE: src/app/student/transcripts/page.tsx
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { downloadOfficialTranscript } from '@/lib/results/transcriptFiles'
import type { OfficialIssue } from '@/lib/results/officialTranscriptPdf'
import { useTranslations as useTx } from 'next-intl'

interface Req {
  id: string
  status: string
  purpose: string
  recipient: string | null
  created_at: string
  rejection_reason: string | null
  issue: { id: string; reference: string; issued_at: string; status: string; student_may_download: boolean } | null
}

const buildSTATUS = (tx: (key: any) => string): Record<string, string> => ({
  requested: tx('waitingForTheRegistry'),
  verified: tx('verifiedWaitingForApproval'),
  issued: tx('issued2'),
  rejected: tx('notApproved'),
  cancelled: tx('cancelled'),
})

export default function StudentTranscriptsPage() {
  const tx = useTx('auto.studentTranscriptsPage')
  const STATUS = buildSTATUS(tx)
  const supabase = useMemo(() => createClient(), [])
  const [reqs, setReqs] = useState<Req[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [purpose, setPurpose] = useState('')
  const [recipient, setRecipient] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error: e } = await supabase.rpc('get_my_transcript_requests')
    if (e) setError(e.message)
    else { setError(null); setReqs((data ?? []) as Req[]) }
    setLoading(false)
  }, [supabase])

  useEffect(() => { void load() }, [load])

  async function submit() {
    setBusy('new')
    const { error: e } = await supabase.rpc('request_tertiary_transcript', { p_purpose: purpose, p_recipient: recipient.trim() || null })
    setBusy(null)
    if (e) { toast.error(e.message); return }
    toast.success(tx('yourRequestHasBeenSent'))
    setPurpose('')
    setRecipient('')
    await load()
  }

  async function cancel(id: string) {
    setBusy(id)
    const { error: e } = await supabase.rpc('cancel_tertiary_transcript_request', { p_request_id: id })
    setBusy(null)
    if (e) toast.error(e.message)
    else { toast.success(tx('requestCancelled')); await load() }
  }

  async function download(issueId: string) {
    setBusy(issueId)
    try {
      const { data, error: e } = await supabase.rpc('get_tertiary_transcript_issue', { p_issue_id: issueId })
      if (e) throw e
      await downloadOfficialTranscript(data as OfficialIssue)
    } catch (e) {
      toast.error((e as { message?: string }).message ?? tx('theTranscriptCouldNotBe'))
    } finally {
      setBusy(null)
    }
  }

  if (loading) return <div className="p-6 text-sm text-ink-muted flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> {tx('loading')}</div>
  const open = reqs.some(r => r.status === 'requested' || r.status === 'verified')

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="page-title mb-1">{tx('officialTranscripts')}</h1>
        <p className="text-sm mb-1"><a href="/student/documents" className="text-brand-600 underline">{tx('myCertificatesAndDocuments')}</a></p>
        <p className="page-subtitle">{tx('anOfficialTranscriptIsIssued')}</p>
      </div>
      {error && <div className="card p-4"><p className="text-sm text-red-600">{error}</p></div>}

      <div className="card">
        <div className="card-header"><h2 className="font-semibold text-sm text-ink">{tx('requestATranscript')}</h2></div>
        <div className="card-body space-y-3">
          <label className="block text-sm"><span className="text-ink-muted">{tx('purpose')}</span>
            <input className="input mt-1" maxLength={300} value={purpose} onChange={e => setPurpose(e.target.value)} disabled={open} />
          </label>
          <label className="block text-sm"><span className="text-ink-muted">{tx('recipientOptional')}</span>
            <input className="input mt-1" maxLength={300} value={recipient} onChange={e => setRecipient(e.target.value)} disabled={open} />
          </label>
          {open && <p className="text-xs text-ink-muted">{tx('youAlreadyHaveAnOpen')}</p>}
          <button className="btn-primary btn btn-sm" disabled={open || !purpose.trim() || busy === 'new'} onClick={() => void submit()}>{tx('sendRequest')}</button>
        </div>
      </div>

      <div className="space-y-3">
        {reqs.map(r => (
          <div key={r.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-ink">{r.purpose}</p>
                <p className="text-xs text-ink-muted">{r.recipient ? `For ${r.recipient} · ` : ''}{tx('requested')} {new Date(r.created_at).toLocaleDateString('en-NG')}</p>
              </div>
              <span className="badge-gray">{STATUS[r.status] ?? r.status}</span>
            </div>
            {r.rejection_reason && <p className="text-sm text-ink-muted mt-2">{tx('reasonGiven')} {r.rejection_reason}</p>}
            {r.issue && (
              <div className="mt-2 text-sm">
                <p className="text-ink">{tx('reference')} <b className="font-mono">{r.issue.reference}</b> {tx('issued')} {new Date(r.issue.issued_at).toLocaleDateString('en-NG')}{r.issue.status !== 'valid' ? ' · withdrawn' : ''}</p>
                <p className="text-xs text-ink-muted">{tx('theRegistryGivesYouThe')}</p>
                {r.issue.student_may_download && r.issue.status === 'valid'
                  ? <button className="btn-secondary btn btn-sm mt-2" disabled={busy === r.issue.id} onClick={() => void download(r.issue!.id)}>{tx('downloadOfficialCopy')}</button>
                  : <p className="text-xs text-ink-muted mt-1">{tx('theRegistryWillSendThis')}</p>}
              </div>
            )}
            {(r.status === 'requested' || r.status === 'verified') && (
              <button className="btn-ghost btn btn-sm mt-2" disabled={busy === r.id} onClick={() => void cancel(r.id)}>{tx('cancelRequest')}</button>
            )}
          </div>
        ))}
        {reqs.length === 0 && <p className="text-sm text-ink-muted">{tx('noRequestsYet')}</p>}
      </div>
    </div>
  )
}