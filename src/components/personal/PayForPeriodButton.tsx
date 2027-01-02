'use client'

import { useState } from 'react'
import { useTranslations as useTx } from 'next-intl'

export default function PayForPeriodButton({ periodKey, amount, provider, label }: {
  periodKey: string
  amount: number
  provider: 'paystack' | 'flutterwave'
  label: string
}) {
  const tx = useTx('auto.componentsPersonalPayForPeriodButton')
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
    setMessage(json.error ?? tx('thePaymentCouldNotBe'))
    setBusy(false)
  }

  return (
    <div>
      <button type="button" onClick={pay} disabled={busy} className="btn-primary btn-sm btn">{busy ? tx('startingPayment') : label}</button>
      {message && <p className="text-xs text-red-600 mt-1">{message}</p>}
    </div>
  )
}