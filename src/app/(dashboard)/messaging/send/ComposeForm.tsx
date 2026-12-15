'use client'

import { useMemo, useState } from 'react'
import { analyseSms, MAX_SEGMENTS } from '@/lib/messaging/sms'
import { queueMessages } from './actions'
import type { QueueResult } from './actions'

interface Contact { id: string; name: string; phone: string; type: string }
interface Prices { standard?: number; unicode?: number }
interface Props {
  contacts: Contact[]
  balance: number
  rate: number | null
  prices: { ng: Prices; intl: Prices }
  batchId: string
  ready: boolean
  nigeriaReady: boolean
}

const PURPOSES: { value: string; label: string; note: string }[] = [
  { value: 'academic', label: 'Academic update', note: 'Results, reports, timetables.' },
  { value: 'administrative', label: 'School notice', note: 'Events, closures, general notices.' },
  { value: 'fee_reminder', label: 'Fee reminder', note: 'Payment reminders.' },
  { value: 'emergency', label: 'Emergency', note: 'Urgent safety messages.' },
  { value: 'marketing', label: 'Promotion', note: 'Needs the contact\u2019s recorded consent.' },
  { value: 'general', label: 'General', note: 'Needs the contact\u2019s recorded consent.' },
]

const REASONS: Record<string, string> = {
  consent_required: 'no recorded consent for this type of message',
  consent_withdrawn: 'consent was withdrawn',
  suppressed: 'the contact opted out',
  insufficient_balance: 'not enough wallet balance',
  pricing_unavailable: 'no price available for that country',
  contact_not_found: 'contact not found',
  nigeria_route_unavailable: 'Nigerian numbers are not connected yet',
  fx_unavailable: 'exchange rate unavailable',
  wallet_error: 'a wallet error',
}

function newBatchId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

const naira = (n: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n)

export default function ComposeForm({ contacts, balance, rate, prices, batchId: initialBatch, ready, nigeriaReady }: Props) {
  const [body, setBody] = useState('')
  const [purpose, setPurpose] = useState('academic')
  const [mode, setMode] = useState<'all' | 'selected'>('selected')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [filter, setFilter] = useState('')
  const [batchId, setBatchId] = useState(initialBatch)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [result, setResult] = useState<QueueResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [waiting, setWaiting] = useState(0)

  const analysis = useMemo(() => analyseSms(body), [body])
  const recipients = mode === 'all' ? contacts : contacts.filter((c) => selected.has(c.id))

  const estimate = useMemo(() => {
    if (!rate) return null
    let total = 0
    let unpriced = 0
    for (const c of recipients) {
      const set = c.phone.startsWith('+234') ? prices.ng : prices.intl
      const unit = set[analysis.segmentType]
      if (!unit) { unpriced++; continue }
      total += Math.ceil(unit * analysis.segments * rate)
    }
    return { total, unpriced }
  }, [recipients, rate, prices, analysis])

  const shown = contacts.filter((c) => !filter || c.name.toLowerCase().includes(filter.toLowerCase()) || c.phone.includes(filter))
  const tooLong = analysis.segments > MAX_SEGMENTS
  const short = estimate ? estimate.total > balance : false
  const canSend = ready && !busy && body.trim().length > 0 && recipients.length > 0 && !tooLong && !!rate

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  async function send() {
    if (!canSend) return
    const sure = window.confirm(`Send this message to ${recipients.length} contact${recipients.length === 1 ? '' : 's'}${estimate ? ` for about ${naira(estimate.total)}` : ''}?`)
    if (!sure) return

    setBusy(true)
    setError(null)
    setResult(null)
    setWaiting(0)
    setProgress('Preparing your messages…')

    try {
      const queued = await queueMessages({ batchId, body, purpose, contactIds: Array.from(selected), allActive: mode === 'all' })
      setResult(queued)
      if (!queued.ok) { setError(queued.error ?? 'Could not queue the messages.'); setBusy(false); setProgress(null); return }

      let rounds = 0
      let remaining = queued.queued
      while (remaining > 0 && rounds < 60) {
        setProgress(`Sending… ${remaining} to go`)
        const res = await fetch('/api/messaging/dispatch', { method: 'POST' })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) { setError(data.error ?? 'Sending paused. The remaining messages are queued.'); break }
        remaining = data.remainingQueued ?? 0
        if (!data.claimed) break
        rounds++
      }
      setWaiting(remaining)
      setProgress(null)
      setBatchId(newBatchId())
    } catch {
      setError('Something went wrong. Your wallet is only charged for messages that were queued; check Recent messages in the wallet.')
      setProgress(null)
    } finally {
      setBusy(false)
    }
  }

  const failureLines = result ? Object.entries(result.failures).map(([k, n]) => `${n} not sent: ${REASONS[k] ?? k}`) : []

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 space-y-4">
        {!ready && (
          <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Messaging is not connected yet, so sending is switched off.</div>
        )}
        {!nigeriaReady && contacts.some((c) => c.phone.startsWith('+234')) && (
          <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Nigerian numbers cannot be messaged until the Nigerian route is connected. They will be skipped and not charged.</div>
        )}

        <div className="card p-4 space-y-3">
          <label className="block text-sm font-medium text-ink">What is this message for?</label>
          <select value={purpose} onChange={(e) => setPurpose(e.target.value)} className="border border-surface-200 rounded px-2 py-1.5 text-sm w-full bg-white">
            {PURPOSES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
          <p className="text-xs text-ink-faint">{PURPOSES.find((p) => p.value === purpose)?.note}</p>

          <label className="block text-sm font-medium text-ink pt-1">Message</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            maxLength={1200}
            className="border border-surface-200 rounded px-2 py-1.5 text-sm w-full bg-white"
            placeholder="Type your message. Start with your school name so parents know who it is from."
          />
          <p className={`text-xs ${tooLong ? 'text-red-600' : 'text-ink-faint'}`}>
            {analysis.units} characters · {analysis.segments} part{analysis.segments === 1 ? '' : 's'} per contact
            {analysis.encoding === 'unicode' ? ' · special characters make each part shorter (70 characters)' : ''}
            {tooLong ? ` · too long, the limit is ${MAX_SEGMENTS} parts` : ''}
          </p>
        </div>

        <div className="card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Who should receive it?</h2>
            <div className="flex gap-3 text-sm">
              <label className="flex items-center gap-1"><input type="radio" checked={mode === 'selected'} onChange={() => setMode('selected')} /> Choose contacts</label>
              <label className="flex items-center gap-1"><input type="radio" checked={mode === 'all'} onChange={() => setMode('all')} /> All {contacts.length} active contacts</label>
            </div>
          </div>
          {mode === 'selected' && (
            <>
              <div className="flex gap-2">
                <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search by name or number" className="border border-surface-200 rounded px-2 py-1.5 text-sm flex-1 bg-white" />
                <button type="button" className="text-xs underline" onClick={() => setSelected(new Set(shown.map((c) => c.id)))}>Select shown</button>
                <button type="button" className="text-xs underline" onClick={() => setSelected(new Set())}>Clear</button>
              </div>
              <div className="max-h-72 overflow-y-auto border border-surface-200 rounded divide-y divide-surface-100">
                {shown.length === 0 && <p className="p-3 text-sm text-ink-faint">No contacts found. Add contacts first.</p>}
                {shown.map((c) => (
                  <label key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-surface-50">
                    <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
                    <span className="flex-1">{c.name}</span>
                    <span className="font-mono text-xs text-ink-faint">{c.phone}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="card p-4 space-y-2">
          <h2 className="text-sm font-semibold text-ink">Summary</h2>
          <p className="text-sm text-ink-muted">Recipients: <strong>{recipients.length}</strong></p>
          <p className="text-sm text-ink-muted">Parts per contact: <strong>{analysis.segments}</strong></p>
          <p className="text-sm text-ink-muted">Estimated cost: <strong>{estimate ? naira(estimate.total) : 'unavailable'}</strong></p>
          {estimate && estimate.unpriced > 0 && <p className="text-xs text-amber-700">{estimate.unpriced} recipient{estimate.unpriced === 1 ? ' has' : 's have'} no price (country not supported yet) and will be skipped.</p>}
          <p className="text-sm text-ink-muted">Wallet balance: <strong>{naira(balance)}</strong></p>
          {short && <p className="text-xs text-red-600">Your balance is below the estimate. <a href="/messaging/wallet" className="underline">Top up your wallet</a>.</p>}
          <button type="button" onClick={send} disabled={!canSend} className="btn-primary btn w-full disabled:opacity-50">
            {busy ? 'Sending…' : 'Send message'}
          </button>
          {progress && <p className="text-xs text-ink-faint">{progress}</p>}
          <p className="text-xs text-ink-faint">A message that cannot be delivered because of a failure on our side is refunded to your wallet.</p>
        </div>

        {error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

        {result && result.ok && (
          <div className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-900 space-y-1">
            <p><strong>{result.queued}</strong> message{result.queued === 1 ? '' : 's'} sent for delivery{result.chargedNgn ? `, ${naira(result.chargedNgn)} charged` : ''}.</p>
            {result.duplicates > 0 && <p>{result.duplicates} were already sent in this batch and were not charged again.</p>}
            {failureLines.map((l) => <p key={l} className="text-amber-800">{l}</p>)}
            {waiting > 0 && <p className="text-amber-800">{waiting} still waiting to go out. They will be retried automatically.</p>}
            <p><a href="/messaging/wallet" className="underline">See delivery status in your wallet</a></p>
          </div>
        )}
      </div>
    </div>
  )
}
