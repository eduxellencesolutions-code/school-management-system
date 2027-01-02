'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>

const REASONS: Record<string, string> = {
  unknown_user: 'The paying account was not found',
  account_locked: 'The account is locked',
  not_a_solo_account: 'The account is not a solo teacher or lecturer',
  billing_country_missing: 'The account has no billing country',
  billing_currency_mismatch: 'The payment currency differs from the account billing currency',
  quote_not_found: 'No price quote matches this payment',
  quote_expired: 'The price quote had expired (older than 48 hours)',
  period_mismatch: 'The paid term differs from the quoted term',
  currency_mismatch: 'The payment currency differs from the quote',
  amount_mismatch: 'The paid amount differs from the quoted amount',
  bad_quote: 'The quote has no valid seat count',
  country_not_supported: 'The billing country is not supported for this gateway and currency',
  country_unverified: 'The payer country was not reported by the gateway',
  country_mismatch: 'The payer country differs from the billing country',
}
const reasonText = (r: unknown) => (r ? REASONS[String(r)] ?? (String(r).startsWith('quote_') ? `The quote is ${String(r).slice(6)}` : String(r)) : '')
const money = (n: unknown, cur: unknown) => `${String(cur ?? '')} ${Number(n ?? 0).toLocaleString('en-NG')}`.trim()
const when = (v: unknown) => (v ? new Date(String(v)).toLocaleString('en-NG') : '')

export default function SeatPaymentReviewsPage() {
  const supabase = useMemo(() => createClient() as any, [])
  const [view, setView] = useState<'pending' | 'resolved'>('pending')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<{ id: string; decision: 'apply' | 'reject' } | null>(null)
  const [evidence, setEvidence] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    const { data, error: e } = await supabase.rpc('admin_list_seat_payment_reviews', { p_view: view })
    if (e) setError(e.message); else setRows((data ?? []) as Row[])
    setLoading(false)
  }, [supabase, view])
  useEffect(() => { void load() }, [load])

  async function submit() {
    if (!open) return
    if (!evidence.trim() || !note.trim()) { toast.error('Enter the evidence reference and a note.'); return }
    const label = open.decision === 'apply' ? 'add the seats to this account' : 'reject this payment (the customer must then be refunded in the gateway)'
    if (!window.confirm(`Confirm: ${label}?`)) return
    setBusy(true)
    const { data, error: e } = await supabase.rpc('resolve_solo_seat_review', { p_payment_id: open.id, p_decision: open.decision, p_evidence_ref: evidence.trim(), p_note: note.trim() })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    toast.success(data?.status === 'applied' ? `Seats added (${data?.seats ?? ''})` : 'Payment rejected. Now refund the customer in the gateway dashboard.')
    setOpen(null); setEvidence(''); setNote('')
    void load()
  }

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div>
        <h1 className="page-title mb-1">Held seat payments</h1>
        <p className="page-subtitle">Seat payments from solo teachers and lecturers that were held for review. Approving adds the seats to the quoted term. Rejecting means the customer must be refunded in the gateway.</p>
      </div>
      <div className="flex gap-2">
        <button onClick={() => setView('pending')} className={`btn-sm btn ${view === 'pending' ? 'btn-primary' : 'btn-secondary'}`}>Awaiting review</button>
        <button onClick={() => setView('resolved')} className={`btn-sm btn ${view === 'resolved' ? 'btn-primary' : 'btn-secondary'}`}>Resolved</button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading ? <Loader2 className="animate-spin" size={16} /> : rows.length === 0 ? <p className="text-sm text-ink-muted">{view === 'pending' ? 'Nothing is waiting for review.' : 'No resolved payments yet.'}</p> : (
        <ul className="flex flex-col gap-3">
          {rows.map(r => (
            <li key={String(r.id)} className="card p-4 text-sm flex flex-col gap-1">
              <p className="font-medium">{String(r.name ?? 'Unnamed')} {r.email ? <span className="text-xs text-ink-muted">({String(r.email)})</span> : null} <span className="text-xs text-ink-faint">{String(r.role ?? '')}</span></p>
              <p>{money(r.amount, r.currency)} via {String(r.provider)} - reference {String(r.reference)} - {when(r.recorded_at)}</p>
              <p>{r.seats ? `${String(r.seats)} seat(s)` : 'Seat count not known'}{r.term ? ` for term ${String(r.term)}` : ''}{r.quoted_amount ? ` - quoted ${money(r.quoted_amount, r.currency)}${r.usd_amount ? ` (USD ${String(r.usd_amount)})` : ''}` : ''}</p>
              <p>Country: billing {String(r.billing_country ?? '-')} / payer {String(r.payer_country ?? 'not reported')} ({String(r.country_check ?? '-')})</p>
              {view === 'pending' ? (
                <>
                  <p className="text-amber-700">Held because: {reasonText(r.review_reason)}</p>
                  {r.approvable === false && <p className="text-red-600">Cannot be approved: {String(r.problem)}. Reject it and refund the customer.</p>}
                  {open && open.id === r.id ? (
                    <div className="flex flex-col gap-2 mt-2 border border-surface-200 rounded p-3 bg-surface-50">
                      <p className="text-xs text-ink-muted">{open.decision === 'apply' ? 'Approve and add the seats' : 'Reject this payment'}</p>
                      <input className="input input-sm" placeholder="Evidence reference (gateway transaction, email or ticket)" value={evidence} onChange={e => setEvidence(e.target.value)} maxLength={300} />
                      <textarea className="input" rows={2} placeholder="Note (why this decision is right)" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} />
                      <div className="flex gap-2">
                        <button disabled={busy} onClick={submit} className="btn-primary btn-sm btn">{busy ? 'Saving...' : 'Confirm'}</button>
                        <button disabled={busy} onClick={() => setOpen(null)} className="btn-secondary btn-sm btn">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2 mt-2">
                      <button disabled={r.approvable === false} onClick={() => { setOpen({ id: String(r.id), decision: 'apply' }); setEvidence(''); setNote('') }} className="btn-primary btn-sm btn">Approve and add seats</button>
                      <button onClick={() => { setOpen({ id: String(r.id), decision: 'reject' }); setEvidence(''); setNote('') }} className="btn-secondary btn-sm btn">Reject</button>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-ink-muted">{String(r.payment_status)} on {when(r.resolved_at)} - evidence {String(r.resolution_evidence ?? '-')} - {String(r.resolution_note ?? '')}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
