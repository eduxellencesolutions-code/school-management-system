'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'

const AMOUNTS = [1000, 2000, 5000, 10000]
const naira = (n: number) => `NGN ${n.toLocaleString('en-NG')}`

export default function SmsTopUp() {
  const t = useTranslations('smsTopUp')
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
      if (!res.ok || !data.checkout_url) { setError(data.error ?? t('errStart')); setBusy(false); return }
      window.location.href = data.checkout_url
    } catch {
      setError(t('errConnect'))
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
        <input inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ''))} placeholder={t('otherAmount')} aria-label={t('otherAmountAria')} className="w-32 rounded border border-surface-200 px-3 py-1.5 text-sm" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={gateway} onChange={(e) => setGateway(e.target.value as 'paystack' | 'flutterwave')} aria-label={t('paymentMethod')} className="rounded border border-surface-200 px-3 py-1.5 text-sm">
          <option value="paystack">{t('payWithPaystack')}</option>
          <option value="flutterwave">{t('payWithFlutterwave')}</option>
        </select>
        <button type="button" onClick={pay} disabled={busy || !valid} className="btn-primary btn disabled:opacity-50">
          {busy ? t('openingCheckout') : valid ? t('addAmount', { amount: naira(value) }) : t('addCredit')}
        </button>
      </div>
      <p className="text-xs text-ink-faint">{t('rangeNote')}</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}