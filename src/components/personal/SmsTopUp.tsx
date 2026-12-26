'use client'

import { useState } from 'react'

const AMOUNTS = [1000, 2000, 5000, 10000]
const naira = (n: number) => `NGN ${n.toLocaleString('en-NG')}`

export default function SmsTopUp() {
  const [amount, setAmount] = useState(2000)
  const [custom, setCustom] = useState('')
  const [gateway, setGateway] = useState<'paystack' | 'flutterwave'>('paystack')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = custom.trim() ? Number(custom) : amount
  const valid = Number.isFinite(value) && value >= 1000 && value <= 500000

  async function pay() {
    setError(null)
    setBusy(true)
    try {
      const res = await fetch('/api/personal/sms/topup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: value, gateway }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.checkout_url) { setError(data.error ?? 'Could not start the payment. Please try again.'); setBusy(false); return }
      window.location.href = data.checkout_url
    } catch {
      setError('Could not start the payment. Please check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {AMOUNTS.map((a) => (
          <button key={a} type="button" onClick={() => { setAmount(a); setCustom('') }}
            className={`rounded border px-3 py-1.5 text-sm ${!custom && amount === a ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-surface-200 text-ink-muted'}`}>{naira(a)}</button>
        ))}
        <input inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Other amount" aria-label="Other amount in naira" className="w-32 rounded border border-surface-200 px-3 py-1.5 text-sm" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={gateway} onChange={(e) => setGateway(e.target.value as 'paystack' | 'flutterwave')} aria-label="Payment method" className="rounded border border-surface-200 px-3 py-1.5 text-sm">
          <option value="paystack">Pay with Paystack</option><option value="flutterwave">Pay with Flutterwave</option>
        </select>
        <button type="button" onClick={pay} disabled={busy || !valid} className="btn-primary btn disabled:opacity-50">{busy ? 'Opening checkout...' : `Add ${valid ? naira(value) : 'credit'}`}</button>
      </div>
      <p className="text-xs text-ink-faint">Minimum NGN 1,000, maximum NGN 500,000 per top-up. This credit pays only for text messages. It is separate from your subscription.</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}