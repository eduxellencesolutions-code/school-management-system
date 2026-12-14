// src/components/billing/FoundingProgrammeCard.tsx
'use client'
import { useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Loader2 } from 'lucide-react'

const money = (n: number | string | null | undefined, cur: string | null | undefined) =>
  `${cur === 'USD' ? '$' : '\u20a6'}${Number(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`

const fmt = (d?: string | null, locale: string = 'en-NG') =>
  d ? new Date(d).toLocaleDateString(locale, { dateStyle: 'medium' }) : '\u2014'

export default function FoundingProgrammeCard() {
  const t = useTranslations('foundingCard')
  const locale = useLocale()
  const [app, setApp] = useState<any | null | undefined>(undefined)
  const [busy, setBusy] = useState<'accept' | 'pay' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const statusText: Record<string, string> = {
    qualified: t('status.qualified'),
    pilot_active: t('status.pilotActive'),
    pilot_complete: t('status.pilotComplete'),
    converted: t('status.converted'),
  }

  async function load() {
    const res = await fetch('/api/tertiary/founding')
    const json = await res.json()
    setApp(json.application ?? null)
  }
  useEffect(() => { load() }, [])

  async function accept() {
    if (!app) return
    setBusy('accept'); setError(null)
    const res = await fetch('/api/tertiary/founding/accept', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ applicationId: app.application_id }),
    })
    const json = await res.json()
    setBusy(null)
    if (!res.ok) { setError(json.error ?? t('errAccept')); return }
    load()
  }

  async function pay() {
    if (!app) return
    setBusy('pay'); setError(null)
    const res = await fetch('/api/tertiary/billing/initiate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'paystack', kind: 'founding_conversion', applicationId: app.application_id }),
    })
    const json = await res.json()
    if (!res.ok || !json.paymentLink) {
      setBusy(null)
      setError(json.error ?? t('errCheckout'))
      return
    }
    window.location.href = json.paymentLink
  }

  if (app === undefined) return null
  if (app === null) return null

  const agreement = app.agreement
  const mustAccept = agreement && !agreement.accepted

  return (
    <div className="card p-5 flex flex-col gap-3">
      <div>
        <p className="text-xs font-semibold text-brand-600 uppercase tracking-wider">{app.campaign_name}</p>
        <p className="text-sm font-medium text-ink mt-1">{statusText[app.status] ?? app.status}</p>
      </div>

      {(app.pilot_started_at || app.pilot_ends_at) && (
        <p className="text-xs text-ink-muted">
          {t('pilotWindow', { start: fmt(app.pilot_started_at, locale), end: fmt(app.pilot_ends_at, locale) })}
        </p>
      )}

      {agreement && (
        <div className="text-sm border border-surface-200 rounded p-3 flex flex-col gap-1">
          <p className="font-medium text-ink">{t('termsTitle')}</p>
          <p className="text-ink-muted">
            {t('termsRate', {
              tier: agreement.tier_name ?? agreement.tier_key,
              price: money(agreement.price_per_student_per_term, agreement.currency),
            })}
          </p>
          <p className="text-xs text-ink-faint">
            {t('termsNote')}
          </p>
          {agreement.accepted ? (
            <p className="text-xs text-green-600">{t('acceptedOn', { date: fmt(agreement.accepted_at, locale) })}</p>
          ) : (
            <button onClick={accept} disabled={busy !== null} className="btn-primary btn-sm btn self-start mt-1 flex items-center gap-1.5">
              {busy === 'accept' && <Loader2 size={13} className="animate-spin" />} {t('acceptTerms')}
            </button>
          )}
        </div>
      )}

      {app.status === 'pilot_complete' && !app.conversion?.already_paid && (
        <div className="text-sm border border-surface-200 rounded p-3 flex flex-col gap-1">
          <p className="font-medium text-ink">{t('convertTitle')}</p>
          <p className="text-ink-muted">
            {t('convertFee', { amount: money(app.conversion?.fee_amount, app.conversion?.fee_currency) })}
          </p>
          {app.conversion?.can_pay ? (
            <button onClick={pay} disabled={busy !== null || mustAccept} className="btn-primary btn-sm btn self-start mt-1 flex items-center gap-1.5 disabled:opacity-50">
              {busy === 'pay' && <Loader2 size={13} className="animate-spin" />} {t('payPaystack')}
            </button>
          ) : (
            <p className="text-xs text-ink-faint">{t('convertClosed')}</p>
          )}
          {mustAccept && <p className="text-xs text-amber-700">{t('mustAccept')}</p>}
        </div>
      )}

      {app.status === 'converted' && (
        <p className="text-xs text-ink-muted">
          {t('convertedOn', { date: fmt(app.converted_at, locale) })}
        </p>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
