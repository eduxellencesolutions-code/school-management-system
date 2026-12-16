'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'

const AMOUNTS = [1000, 2000, 5000, 10000]
const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`

export default function TopUpForm() {
  const params = useSearchParams()
  const returned = params.get('topup')
  const [amount, setAmount] = useState<number>(2000)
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
      const res = await fetch('/api/messaging/wallet/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: value, gateway }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.checkout_url) {
        setError(data.error ?? 'Could not start the payment. Please try again.')
        setBusy(false)
        return
      }
      window.location.href = data.checkout_url
    } catch {
      setError('Could not start the payment. Please check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 space-y-3">
      {returned && (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">
          Thank you. We are confirming your payment. Your balance updates as soon as it is confirmed, usually within a minute. Refresh this page to see it.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {AMOUNTS.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => { setAmount(a); setCustom('') }}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${!custom && amount === a ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-300 text-gray-700'}`}
          >
            {naira(a)}
          </button>
        ))}
        <input
          inputMode="numeric"
          value={custom}
          onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ''))}
          placeholder="Other amount"
          aria-label="Other amount in naira"
          className="w-36 rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={gateway}
          onChange={(e) => setGateway(e.target.value as 'paystack' | 'flutterwave')}
          aria-label="Payment method"
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
        >
          <option value="paystack">Pay with Paystack</option>
          <option value="flutterwave">Pay with Flutterwave</option>
        </select>
        <button
          type="button"
          onClick={pay}
          disabled={busy || !valid}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Opening checkout…' : `Add ${valid ? naira(value) : 'credit'}`}
        </button>
      </div>
      <p className="text-xs text-ink-faint">Minimum ₦1,000, maximum ₦500,000 per top-up.</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
