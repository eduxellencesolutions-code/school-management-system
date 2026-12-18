'use client'

import { useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export function formatCurrency(amount: number | null | undefined, currency: string = 'NGN') {
  if (amount == null) return '\u2014'
  const locale = currency === 'NGN' ? 'en-NG' : 'en-US'
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
  } catch {
    return `${currency} ${amount.toLocaleString('en', { maximumFractionDigits: 2 })}`
  }
}

const fmtDate = (s: string, locale: string = 'en-GB') =>
  new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })

export interface Entitlement {
  status: 'pilot' | 'paid' | 'grace' | 'expired' | 'never_paid'
  entitled: boolean
  paid_until: string | null
  grace_ends_at: string | null
  between_periods?: boolean
  pilot?: { pilot_ends_at: string } | null
  next_period?: { period_start: string } | null
}
export interface PendingQuote { id: string; amount_due: number; currency: string; period_label: string | null; expires_at: string }
interface Estimate { amount_due: number; currency: string; student_count: number; billing_cycle: string }

function statusLine(e: Entitlement | null, t: ReturnType<typeof useTranslations>, locale: string): string {
  if (!e) return ''
  switch (e.status) {
    case 'pilot':
      return e.pilot ? t('status.pilotUntil', { date: fmtDate(e.pilot.pilot_ends_at, locale) }) : t('status.pilot')
    case 'paid':
      if (e.between_periods && e.paid_until) {
        return e.next_period
          ? t('status.paidBetweenNext', { paidUntil: fmtDate(e.paid_until, locale), nextStart: fmtDate(e.next_period.period_start, locale) })
          : t('status.paidBetween', { paidUntil: fmtDate(e.paid_until, locale) })
      }
      return e.paid_until ? t('status.activeUntil', { date: fmtDate(e.paid_until, locale) }) : t('status.active')
    case 'grace':
      return e.grace_ends_at ? t('status.graceUntil', { date: fmtDate(e.grace_ends_at, locale) }) : t('status.grace')
    case 'expired':
      return e.paid_until ? t('status.expiredOn', { date: fmtDate(e.paid_until, locale) }) : t('status.expired')
    default:
      return t('status.neverPaid')
  }
}

export default function TertiaryPaymentPanel({ estimate, entitlement, pendingQuote }: {
  estimate: Estimate; entitlement: Entitlement | null; pendingQuote: PendingQuote | null
}) {
  const t = useTranslations('tertPay')
  const locale = useLocale()
  const supabase = createClient()
  const [provider, setProvider] = useState<'paystack' | 'flutterwave'>('paystack')
  const [loading, setLoading] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const enabled = process.env.NEXT_PUBLIC_TERTIARY_BILLING_ENABLED === 'true'

  // A pending quote is a locked offer: show ITS amount, not today's estimate.
  const amount = pendingQuote ? pendingQuote.amount_due : estimate.amount_due
  const currency = pendingQuote ? pendingQuote.currency : estimate.currency

  async function pay() {
    setLoading(true)
    try {
      const res = await fetch('/api/tertiary/billing/initiate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider }),
      })
      const data = await res.json()
      if (data.paymentLink) { window.location.href = data.paymentLink; return }
      toast.error(data.error ?? t('errStart'))
    } catch {
      toast.error(t('errNetwork'))
    }
    setLoading(false)
  }

  async function cancelQuote() {
    if (!pendingQuote) return
    setCancelling(true)
    const { error } = await supabase.rpc('cancel_tertiary_payment_quote', { p_quote_id: pendingQuote.id })
    if (error) { toast.error(error.message); setCancelling(false); return }
    window.location.reload()
  }

  return (
    <div className="border border-surface-200 rounded-lg p-4 flex flex-col gap-3">
      {entitlement && <p className="text-sm font-medium text-ink">{statusLine(entitlement, t, locale)}</p>}

      <div className="text-sm text-ink-muted">
        {pendingQuote ? (
          <>
            {t('lockedPrefix')}{' '}
            <span className="font-medium text-ink">{formatCurrency(amount, currency)}</span>
            {pendingQuote.period_label ? ` ${t('forPeriod', { period: pendingQuote.period_label })}` : ''}{' '}
            {t('lockedSuffix', { date: fmtDate(pendingQuote.expires_at, locale) })}
          </>
        ) : (
          <>
            {t('summary', {
              count: estimate.student_count,
              cycle: t(estimate.billing_cycle === 'annual' ? 'annual' : 'termly'),
            })}{' '}
            {t('dueLabel')}{' '}
            <span className="font-medium text-ink">{formatCurrency(amount, currency)}</span>.{' '}
            {t('periodNote')}
          </>
        )}
      </div>

      {!enabled ? (
        <p className="text-xs text-ink-faint">{t('disabled')}</p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-ink">{t('chooseMethod')}</p>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="tertiary_provider" checked={provider === 'paystack'} onChange={() => setProvider('paystack')} /> {t('paystack')}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="tertiary_provider" checked={provider === 'flutterwave'} onChange={() => setProvider('flutterwave')} /> {t('flutterwave')}
            </label>
          </div>
          <div className="flex gap-2">
            <button onClick={pay} disabled={loading || cancelling} className="btn-primary btn-sm btn disabled:opacity-50">
              {loading ? <Loader2 size={13} className="animate-spin" /> : t('continuePay')}
            </button>
            {pendingQuote && (
              <button onClick={cancelQuote} disabled={loading || cancelling} className="btn-secondary btn-sm btn disabled:opacity-50">
                {cancelling ? <Loader2 size={13} className="animate-spin" /> : t('cancelPayment')}
              </button>
            )}
          </div>
          <p className="text-xs text-ink-faint">{t('confirmNote')}</p>
        </>
      )}
    </div>
  )
}
