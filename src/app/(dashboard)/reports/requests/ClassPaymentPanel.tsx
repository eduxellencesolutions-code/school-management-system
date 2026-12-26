'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

export type PanelClass = { group_id: string; name: string; students: number; status: string }

const NAIRA = '\u20a6'
const fmt = (n: unknown) => Number(n ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const local = (cur: string, n: unknown) => (cur === 'NGN' ? NAIRA : `${cur} `) + fmt(n)
const usd = (n: unknown) => `$${fmt(n)}`

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.error || 'Something went wrong. Please try again.')
  return json
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-1.5 border-b border-surface-100 text-sm ${strong ? 'font-semibold' : ''}`}>
      <span className="text-ink-muted">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  )
}

export default function ClassPaymentPanel({ classes }: { classes: PanelClass[] }) {
  const router = useRouter()
  const [selected, setSelected] = useState<string[]>([])
  const [preview, setPreview] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const seq = useRef(0)

  async function refreshPreview(ids: string[]) {
    const mine = ++seq.current
    setPreview(null)
    setError('')
    setInfo('')
    if (ids.length === 0) { setBusy(false); return }
    setBusy(true)
    try {
      const p = await post('/api/billing/class-results/preview', { group_ids: ids })
      if (mine === seq.current) setPreview(p)
    } catch (e: any) {
      if (mine === seq.current) setError(e.message)
    } finally {
      if (mine === seq.current) setBusy(false)
    }
  }

  function toggle(id: string) {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]
    setSelected(next)
    refreshPreview(next)
  }

  function selectAll() {
    const next = selected.length === classes.length ? [] : classes.map((c) => c.group_id)
    setSelected(next)
    refreshPreview(next)
  }

  async function pay() {
    setBusy(true)
    setError('')
    try {
      const r = await post('/api/billing/class-results/initiate', { group_ids: selected })
      if (r.checkout_url) { window.location.href = r.checkout_url; return }
      setInfo(r.message || 'No payment is needed.')
      router.refresh()
      setBusy(false)
    } catch (e: any) {
      setError(e.message)
      setBusy(false)
    }
  }

  async function allocate() {
    setBusy(true)
    setError('')
    try {
      await post('/api/billing/class-results/allocate', { group_ids: selected })
      setInfo('The selected classes are now unlocked for result generation.')
      setSelected([])
      setPreview(null)
      router.refresh()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (classes.length === 0) {
    return <div className="card p-4 text-sm text-ink-muted">No submitted class is waiting for payment.</div>
  }

  const cur: string = preview?.currency ?? 'NGN'

  return (
    <div className="card p-4 space-y-4">
      <div>
        <h2 className="font-semibold">Unlock classes</h2>
        <p className="text-xs text-ink-muted">
          Select the submitted classes you want to pay for or cover with existing school credit. Only the selected classes are unlocked.
        </p>
      </div>

      <div className="space-y-2">
        <button type="button" onClick={selectAll} className="text-xs underline text-ink-muted">
          {selected.length === classes.length ? 'Clear selection' : 'Select all'}
        </button>
        {classes.map((c) => (
          <label key={c.group_id} className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={selected.includes(c.group_id)} onChange={() => toggle(c.group_id)} />
            <span className="font-medium">{c.name}</span>
            <span className="text-xs text-ink-muted">{c.students} active students submitted</span>
          </label>
        ))}
      </div>

      {busy && !preview && <p className="text-sm text-ink-muted">Working...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {info && <p className="text-sm text-green-700">{info}</p>}

      {preview && (
        <div className="space-y-3">
          <div>
            <Row label="Selected classes" value={(preview.per_class ?? []).map((c: any) => `${c.name} (${c.new_students})`).join(', ')} />
            <Row label="Students already billed this term" value={String(preview.already_billed_count)} />
            <Row label="New eligible students in selected classes" value={String(preview.new_student_count)} />
            <Row label="Cumulative unique eligible students this term" value={String(preview.cumulative_count)} />
            <Row label="Standard rate per student" value={usd(preview.rate_usd)} />
            <Row label="Student-based amount" value={usd(preview.student_amount_usd)} />
            <Row label="School-term minimum (applied once per school)" value={usd(preview.minimum_usd)} />
            <Row label="Cumulative school-term liability" value={usd(preview.liability_usd)} />
            <Row label="Previous confirmed payments" value={usd(preview.paid_before_usd)} />
            <Row label="Additional amount payable" value={usd(preview.due_usd)} strong />
            {!preview.covered_by_credit && (
              <Row label={`You will pay in ${cur}`} value={local(cur, preview.local_due)} strong />
            )}
          </div>

          {preview.is_founding && (
            <p className="text-xs text-ink-muted">
              Founding 500 offer: a flat {local(cur, preview.founding_flat_local)} covers your whole school for this first term, however many students you have. Later terms use the standard rate.
            </p>
          )}

          {preview.covered_by_credit ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-green-700">Covered by existing school-term payment. No additional payment required.</p>
              <button type="button" className="btn-primary btn" disabled={busy} onClick={allocate}>
                {busy ? 'Working...' : 'Confirm allocation to selected classes'}
              </button>
            </div>
          ) : (
            <button type="button" className="btn-primary btn" disabled={busy} onClick={pay}>
              {busy ? 'Working...' : `Pay ${local(cur, preview.local_due)}`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}