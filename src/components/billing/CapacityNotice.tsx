'use client'
import { useCallback, useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

export default function CapacityNotice({ orgId }: { orgId: string }) {
  const t = useTranslations('cap')
  const tn = useTranslations('nav')
  const locale = useLocale()
  const loc = (cur: string) => (cur === 'USD' ? 'en-US' : locale === 'en' ? 'en-NG' : locale)
  const money = (n: any, cur: string) => new Intl.NumberFormat(loc(cur), { style: 'currency', currency: cur }).format(Number(n))
  const day = (d: string) => new Date(d).toLocaleDateString(locale === 'en' ? 'en-NG' : locale, { day: '2-digit', month: 'short', year: 'numeric' })
  const planName = (k: string) => (tn.has(`plans.${k}`) ? tn(`plans.${k}`) : k.replace(/_/g, ' '))
  const b = (c: any) => <b>{c}</b>

  const supabase = createClient()
  const [s, setS] = useState<any>(null)
  const [gateways, setGateways] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    const a = await supabase.rpc('get_capacity_status', { p_org_id: orgId }); if (!a.error) setS(a.data)
    const g = await supabase.rpc('resolve_org_billing', { p_org_id: orgId }); if (!g.error) setGateways(g.data?.gateways ?? [])
  }, [orgId])
  useEffect(() => { load() }, [load])
  if (!s?.active_period) return null
  const unit = s.org_type === 'centre' ? t('unitLearners') : t('unitStudents')
  const p = s.purchased, q = s.open_quote
  async function pay(provider: string) {
    setBusy(true)
    const res = await fetch('/api/billing/topup/initiate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quoteId: q.id, provider }) })
    const data = await res.json(); setBusy(false)
    if (data.paymentLink) window.location.href = data.paymentLink; else toast.error(data.error ?? t('errCheckout'))
  }
  async function dispute() {
    const reason = window.prompt(t('disputePrompt')); if (!reason?.trim()) return
    const { error } = await supabase.rpc('dispute_topup_quote', { p_quote_id: q.id, p_reason: reason })
    if (error) toast.error(error.message); else { toast.success(t('disputed')); load() }
  }
  return (
    <section className="card p-5 flex flex-col gap-2 text-sm">
      <h2 className="font-semibold text-ink">{t('title')}</h2>
      <p>{t.rich('covers', { b, capacity: p.capacity, unit, limit: s.tolerance_limit, count: s.verified_count })}</p>
      {q ? (
        <div className="border border-amber-200 bg-amber-50 rounded p-3 flex flex-col gap-1">
          <p>{t.rich('quote', { b, amount: money(q.amount_due, q.currency), plan: planName(q.target_plan), count: q.verified_count })}</p>
          <p className="text-xs">
            {t('calc', { target: money(q.target_price, q.currency), current: money(q.current_price, q.currency), days: q.remaining_days, period: q.period_days, issued: day(q.issued_at), due: day(q.due_at) })}
            {q.status === 'disputed' ? ` ${t('paused')}` : ''}
          </p>
          <p className="text-xs">{t('fixed')}</p>
          {q.status === 'issued' && <div className="flex gap-2 flex-wrap">
            {gateways.map(g => <button key={g} disabled={busy} onClick={() => pay(g)} className="btn-primary btn-sm btn capitalize">{t('payWith', { provider: g })}</button>)}
            <button onClick={dispute} className="btn-secondary btn-sm btn">{t('dispute')}</button></div>}
        </div>
      ) : s.over_tolerance && s.target ? (
        <p>{t.rich('over', { b, plan: planName(s.target.plan), amount: money(s.amount, p.currency), days: s.remaining_days, period: s.period_days })}</p>
      ) : s.over_tolerance && s.custom_required ? <p>{t('custom')}</p>
      : <p>{t('within')}</p>}
      <p className="text-xs text-ink-muted">{t('footer')}</p>
    </section>
  )
}
