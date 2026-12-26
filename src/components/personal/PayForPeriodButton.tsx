'use client'

import { useState } from 'react'

export default function PayForPeriodButton({ periodKey, amount, provider, label }: {
  periodKey: string
  amount: number
  provider: 'paystack' | 'flutterwave'
  label: string
}) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function pay() {
    setBusy(true)
    setMessage('')
    const res = await fetch('/api/billing/personal/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ periodKey, provider, expectedAmount: amount }),
    })
    const json = await res.json().catch(() => ({}))
    if (res.ok && json.paymentLink) {
      window.location.href = json.paymentLink
      return
    }
    setMessage(json.error ?? 'The payment could not be started.')
    setBusy(false)
  }

  return (
    <div>
      <button type="button" onClick={pay} disabled={busy} className="btn-primary btn-sm btn">{busy ? 'Starting payment...' : label}</button>
      {message && <p className="text-xs text-red-600 mt-1">{message}</p>}
    </div>
  )
}