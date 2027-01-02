'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>

const money = (n: unknown, cur: unknown) => `${String(cur ?? '')} ${Number(n ?? 0).toLocaleString('en-NG')}`.trim()
const when = (v: unknown) => (v ? new Date(String(v)).toLocaleString('en-NG') : '')
const PROVIDERS = ['paystack', 'flutterwave', 'polar']

export default function PaymentDisputesPage() {
  const supabase = useMemo(() => createClient(), [])
  const [filter, setFilter] = useState('')
  const [disputes, setDisputes] = useState<Row[]>([])
  const [reviews, setReviews] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [d, setD] = useState({ provider: 'paystack', payment_ref: '', state: 'open', amount: '', dispute_ref: '', reason: '' })
  const [rf, setRf] = useState({ provider: 'paystack', payment_ref: '', amount: '', kind: 'refund', reason: '', review_id: '' })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const db = supabase as any
    const [a, b] = await Promise.all([
      db.rpc('admin_list_disputes', { p_status: filter || null }),
      db.rpc('admin_list_refund_reviews'),
    ])
    if (a.error) setError(a.error.message)
    else setDisputes((a.data ?? []) as Row[])
    if (!b.error) setReviews((b.data ?? []) as Row[])
    setLoading(false)
  }, [supabase, filter])

  useEffect(() => { void load() }, [load])

  async function recordDispute(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const { data, error: err } = await (supabase as any).rpc('admin_record_dispute', {
      p_provider: d.provider, p_payment_ref: d.payment_ref.trim(), p_state: d.state, p_reason: d.reason.trim(),
      p_dispute_ref: d.dispute_ref.trim() || null, p_amount: d.amount.trim() ? Number(d.amount) : null,
    })
    setBusy(false)
    if (err) { toast.error(err.message); return }
    toast.success(`Recorded: ${String((data as Row | null)?.status ?? 'done')}`)
    setD({ ...d, payment_ref: '', dispute_ref: '', amount: '', reason: '' })
    void load()
  }

  async function recordRefund(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const { data, error: err } = await (supabase as any).rpc('admin_record_refund', {
      p_provider: rf.provider, p_payment_ref: rf.payment_ref.trim(), p_amount: Number(rf.amount), p_kind: rf.kind, p_reason: rf.reason.trim(),
      p_refund_ref: null, p_review_id: rf.review_id || null,
    })
    setBusy(false)
    if (err) { toast.error(err.message); return }
    toast.success(`Recorded: ${String((data as Row | null)?.status ?? 'done')}`)
    setRf({ ...rf, payment_ref: '', amount: '', reason: '', review_id: '' })
    void load()
  }

  const input = 'border border-surface-200 rounded px-2 py-1.5 text-sm w-full'

  return (
    <div className="flex flex-col gap-6 max-w-6xl">
      <div>
        <h1 className="page-title mb-1">Payment disputes and refunds</h1>
        <p className="text-sm mt-1"><a href="/seat-payment-reviews" className="text-brand-600 underline">Held seat payments</a></p>
        <p className="page-subtitle">An open dispute holds the commission. A won dispute releases it. A lost or accepted dispute, or a confirmed refund, reverses it.</p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="card p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-ink">Disputes</h2>
          <select className="border border-surface-200 rounded px-2 py-1 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All</option><option value="open">Open</option><option value="won">Won</option><option value="lost">Lost</option>
            <option value="accepted">Accepted</option><option value="needs_review">Needs review</option>
          </select>
        </div>
        {loading ? <Loader2 className="animate-spin" size={16} /> : disputes.length === 0 ? <p className="text-sm text-ink-muted">No disputes.</p> : (
          <ul className="flex flex-col gap-3">
            {disputes.map((x) => (
              <li key={String(x.id)} className="border border-surface-200 rounded p-3 text-sm flex flex-col gap-1">
                <p><strong>{String(x.status)}</strong> - {String(x.provider)} dispute {String(x.dispute_ref)} - opened {when(x.opened_at)}{x.resolved_at ? `, resolved ${when(x.resolved_at)}` : ''}</p>
                <p>Customer: {String(x.customer ?? '-')}{x.customer_email ? ` (${String(x.customer_email)})` : ''}</p>
                <p>Payment: {String(x.payment_reference ?? '-')} - {money(x.payment_amount, x.payment_currency)} - {String(x.plan ?? '')}</p>
                {x.review_note && <p className="text-amber-700">{String(x.review_note)}</p>}
                {(x.commissions as Row[] | undefined)?.map((c) => (
                  <p key={String(c.id)}>Commission: {String(c.representative)} ({String(c.code)}) - {money(c.amount, 'NGN')}{c.original_amount ? ` (was ${money(c.original_amount, 'NGN')})` : ''} - {String(c.status)}{c.held ? ' - on hold' : ''}{c.kind ? ` - ${String(c.kind)}` : ''}</p>
                ))}
                <details><summary className="cursor-pointer text-ink-muted">History</summary>
                  <ul className="mt-1 text-xs text-ink-muted">{(x.history as Row[] | undefined)?.map((h, i) => <li key={i}>{when(h.at)} - {String(h.event)}{h.note ? `: ${String(h.note)}` : ''}</li>)}</ul>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">Record a dispute</h2>
        <p className="text-xs text-ink-muted">Paystack disputes are recorded automatically. Use this for Flutterwave and Polar, or to correct one.</p>
        <form onSubmit={recordDispute} className="grid sm:grid-cols-3 gap-2">
          <select className={input} value={d.provider} onChange={(e) => setD({ ...d, provider: e.target.value })}>{PROVIDERS.map((p) => <option key={p}>{p}</option>)}</select>
          <input className={input} placeholder="Payment reference" value={d.payment_ref} onChange={(e) => setD({ ...d, payment_ref: e.target.value })} required />
          <select className={input} value={d.state} onChange={(e) => setD({ ...d, state: e.target.value })}>
            <option value="open">Open (hold the commission)</option><option value="won">Won (release)</option><option value="lost">Lost (reverse)</option><option value="accepted">Accepted (reverse)</option>
          </select>
          <input className={input} placeholder="Dispute reference (optional)" value={d.dispute_ref} onChange={(e) => setD({ ...d, dispute_ref: e.target.value })} />
          <input className={input} placeholder="Disputed amount (optional)" inputMode="decimal" value={d.amount} onChange={(e) => setD({ ...d, amount: e.target.value })} />
          <input className={input} placeholder="Reason" value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} required />
          <button type="submit" disabled={busy} className="btn-primary btn sm:col-span-3">{busy ? 'Saving...' : 'Record dispute'}</button>
        </form>
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">Refunds waiting for review</h2>
        {reviews.length === 0 ? <p className="text-sm text-ink-muted">Nothing waiting.</p> : (
          <ul className="flex flex-col gap-1 text-sm">
            {reviews.map((r) => (
              <li key={String(r.id)} className="flex flex-wrap items-center gap-2">
                <span>{String(r.provider)} {String(r.kind)} {String(r.ref)} {r.amount ? `- ${money(r.amount, r.currency)}` : ''} - {String(r.note ?? '')}</span>
                <button type="button" className="btn-secondary btn-sm btn" onClick={() => setRf({ ...rf, provider: String(r.provider), kind: String(r.kind), payment_ref: String(r.payment_ref ?? ''), amount: r.amount ? String(r.amount) : '', review_id: String(r.id) })}>Use</button>
              </li>
            ))}
          </ul>
        )}
        <h3 className="font-medium text-ink mt-2">Record a refund</h3>
        <form onSubmit={recordRefund} className="grid sm:grid-cols-3 gap-2">
          <select className={input} value={rf.provider} onChange={(e) => setRf({ ...rf, provider: e.target.value })}>{PROVIDERS.map((p) => <option key={p}>{p}</option>)}</select>
          <input className={input} placeholder="Payment reference" value={rf.payment_ref} onChange={(e) => setRf({ ...rf, payment_ref: e.target.value })} required />
          <input className={input} placeholder="Amount refunded" inputMode="decimal" value={rf.amount} onChange={(e) => setRf({ ...rf, amount: e.target.value })} required />
          <select className={input} value={rf.kind} onChange={(e) => setRf({ ...rf, kind: e.target.value })}><option value="refund">Refund</option><option value="chargeback">Chargeback</option></select>
          <input className={input + ' sm:col-span-2'} placeholder="Reason" value={rf.reason} onChange={(e) => setRf({ ...rf, reason: e.target.value })} required />
          <button type="submit" disabled={busy} className="btn-primary btn sm:col-span-3">{busy ? 'Saving...' : 'Record refund and reverse commission'}</button>
        </form>
      </section>
    </div>
  )
}