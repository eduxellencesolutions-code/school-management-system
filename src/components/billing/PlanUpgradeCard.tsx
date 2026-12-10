'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { getPrice, getAnnualSavingsPercent, BillingCycle, Currency, PaidPlan } from '@/lib/payments/pricing'

interface Props {
  plan: PaidPlan
  label: string
}

const SOLO_PLANS: PaidPlan[] = ['solo_teacher_pro']

export default function PlanUpgradeCard({ plan, label }: Props) {
  const t = useTranslations('upgrade')
  const tn = useTranslations('nav')
  const locale = useLocale()
  const router = useRouter()
  const [cycle, setCycle] = useState<BillingCycle>('annual')
  const [currency] = useState<Currency>('NGN')
  const [loadingProvider, setLoadingProvider] = useState<'flutterwave' | 'paystack' | null>(null)

  const price = getPrice(plan, currency, cycle)
  const symbol = currency === 'NGN' ? '\u20A6' : '$'
  const isSolo = SOLO_PLANS.includes(plan)
  const displayLabel = tn.has(`plans.${plan}`) ? tn(`plans.${plan}`) : label

  async function checkout(provider: 'flutterwave' | 'paystack') {
    if (isSolo) {
      router.push('/settings/billing/solo')
      return
    }
    setLoadingProvider(provider)
    try {
      const res = await fetch('/api/billing/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, currency, cycle, provider }),
      })
      const data = await res.json()
      if (data.paymentLink) {
        window.location.href = data.paymentLink
      } else {
        toast.error(data.error ?? t('failed'))
        setLoadingProvider(null)
      }
    } catch {
      toast.error(t('failed'))
      setLoadingProvider(null)
    }
  }

  return (
    <div className="p-3 border border-surface-200 rounded-lg flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink">{displayLabel}</p>
        <div className="flex gap-1 text-xs"><span className="px-2 py-0.5 rounded bg-brand-500 text-white">{'\u20A6'} NGN</span></div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-1">
          <span className="text-lg font-bold text-ink">{symbol}{price.toLocaleString(locale)}</span>
          <span className="text-xs text-ink-muted">/ {cycle === 'annual' ? t('perYear') : t('perTerm')}</span>
        </div>
        <div className="flex gap-1 text-xs">
          <button
            onClick={() => setCycle('termly')}
            className={`px-2 py-0.5 rounded ${cycle === 'termly' ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-muted'}`}
          >
            {t('termly')}
          </button>
          <button
            onClick={() => setCycle('annual')}
            className={`px-2 py-0.5 rounded ${cycle === 'annual' ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-muted'}`}
          >
            {t('annualSave', { percent: getAnnualSavingsPercent(plan, currency) })}
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => checkout('flutterwave')}
          disabled={loadingProvider !== null}
          className="btn-primary btn-sm btn flex-1 disabled:opacity-50"
        >
          {isSolo ? t('solo') : loadingProvider === 'flutterwave' ? <Loader2 size={13} className="animate-spin" /> : t('flutterwave')}
        </button>
        {!isSolo && (
          <button
            onClick={() => checkout('paystack')}
            disabled={loadingProvider !== null}
            className="btn-secondary btn-sm btn flex-1 disabled:opacity-50"
          >
            {loadingProvider === 'paystack' ? <Loader2 size={13} className="animate-spin" /> : t('paystack')}
          </button>
        )}
      </div>
    </div>
  )
}