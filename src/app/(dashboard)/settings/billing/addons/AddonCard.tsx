'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useTranslations as useTx } from 'next-intl'

export interface AddonOption { period: 'annual' | 'term'; label: string; priceUsd: number }

interface Props {
  addonKey: 'custom_domain' | 'white_label'
  title: string
  points: string[]
  status: 'none' | 'active' | 'grace' | 'expired'
  statusLine: string
  includedNote: string | null
  options: AddonOption[]
}

const BADGE: Record<string, string> = {
  none: 'bg-surface-100 text-ink-faint border-surface-200',
  active: 'bg-green-50 text-green-700 border-green-200',
  grace: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  expired: 'bg-red-50 text-red-700 border-red-200',
}

export default function AddonCard({ addonKey, title, points, status, statusLine, includedNote, options }: Props) {
  const tx = useTx('auto.dashboardSettingsBillingAddonsAddonCard')
  const t = useTranslations('addonCard')
  const [period, setPeriod] = useState<'annual' | 'term'>(options[0]?.period ?? 'annual')
  const [busy, setBusy] = useState(false)
  const [gateway, setGateway] = useState<'paystack' | 'flutterwave' | 'polar'>('paystack')
  const [error, setError] = useState<string | null>(null)
  const chosen = options.find((o) => o.period === period) ?? options[0]

  const BADGE_TEXT: Record<string, string> = {
    none: t('notPurchased'),
    active: t('active'),
    grace: t('grace'),
    expired: t('expired'),
  }

  async function buy() {
    setError(null)
    setBusy(true)
    try {
      const res = await fetch('/api/billing/addons/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addon: addonKey, period, preferredGateway: gateway }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.checkout_url) {
        setError(data.error ?? t('paymentError'))
        setBusy(false)
        return
      }
      // Success — redirect handled by the response URL
      if (data.checkout_url) {
        window.location.href = data.checkout_url
        return
      }
    } catch {
      setError(t('connectionError'))
    }
    setBusy(false)
  }

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        <span className={`text-xs px-2 py-0.5 rounded-full border ${BADGE[status]}`}>{BADGE_TEXT[status]}</span>
      </div>
      <ul className="text-xs text-ink-muted list-disc pl-4 mb-3 space-y-0.5">
        {points.map((p) => <li key={p}>{p}</li>)}
      </ul>
      <p className="text-xs text-ink-faint mb-3">{statusLine}</p>

      {includedNote ? (
        <p className="text-xs text-green-700">{includedNote}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {options.length > 1 && (
            <select value={period} onChange={(e) => setPeriod(e.target.value as 'annual' | 'term')} className="input w-auto" aria-label={t('billingPeriod')}>
              {options.map((o) => <option key={o.period} value={o.period}>{o.label}: ${o.priceUsd}</option>)}
            </select>
          )}
          {options.length === 1 && chosen && <span className="text-sm font-medium text-ink">{chosen.label}: ${chosen.priceUsd}</span>}
          <select value={gateway} onChange={(e) => setGateway(e.target.value as 'paystack' | 'flutterwave' | 'polar')} className="input w-auto" aria-label={t('paymentMethod')}>
            <option value="paystack">{tx('payWithPaystack')}</option>
            <option value="flutterwave">{tx('payWithFlutterwave')}</option>
            <option value="polar">{tx('payWithCardPolar')}</option>
          </select>
          <button type="button" onClick={buy} disabled={busy || !chosen} className="btn-primary btn btn-sm">
            {busy ? t('openingCheckout') : status === 'none' ? t('buy') : t('renew')}
          </button>
        </div>
      )}
      <p className="text-xs text-ink-faint mt-2">{t('chargeNote')}</p>
      {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
    </div>
  )
}