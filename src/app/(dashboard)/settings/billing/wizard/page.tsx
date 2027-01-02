'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import toast from 'react-hot-toast'
import { Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { labelText } from '@/lib/billing/labelText'
import { useTranslations as useTx } from 'next-intl'

type Cycle = 'termly' | 'annual' | 'monthly' | 'quarterly'
interface Card { key: string; name: string; capacity: string; eligible: boolean; reasons: string[]; prices: Record<string, number | null>; rates?: Record<string, number | null>; note?: string; benefits: string[]; recommended: boolean; free?: boolean }

function makeMoney(locale: string) {
  return (n: number | null | undefined, cur = 'NGN') =>
    n == null ? '—' : new Intl.NumberFormat(cur === 'USD' ? 'en-US' : locale === 'en' ? 'en-NG' : locale, { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(n)
}

function buildCards(s: any, t: any, L: any, money: ReturnType<typeof makeMoney>, locale: string): Card[] {
  const opts: any[] = s?.options ?? []
  const cur = s?.currency ?? 'NGN'
  const num = (n: any) => Number(n).toLocaleString(locale)
  const exceeded = (o: any) =>
    (o.exceeded ?? []).map((e: any) => t('reasonExceed', { limit: e.limit, current: e.current, max: e.max }))
      .concat(o.eligible && !o.purchasable ? [t('reasonNotOnline')] : [])

  if (s?.org_type === 'university') {
    return opts.map(o => {
      const tm = o.termly, a = o.annual
      return {
        key: o.tier_key, name: o.name,
        capacity: o.max_students ? t('capUni', { min: num(o.min_students), max: num(o.max_students) }) : t('capUniOpen', { min: num(o.min_students) }),
        eligible: !!tm?.eligible && !o.is_custom,
        reasons: tm?.eligible ? [] : [o.is_custom ? t('reasonCustom') : t('reasonAbove')],
        prices: { termly: tm?.eligible ? Number(tm.amount_due) : null, annual: a?.eligible ? Number(a.amount_due) : null },
        rates: { termly: tm?.unit_price != null ? Number(tm.unit_price) : null, annual: a?.amount_due != null && a?.billable_quantity ? Number(a.amount_due) / Number(a.billable_quantity) : null },
        note: tm?.eligible ? ((tm.minimum_adjusted || a?.minimum_adjusted)
          ? t('noteMin', { amount: money(Number(tm.minimum_invoice), cur) })
          : tm.quantity_is_minimum ? t('noteQtyMin', { billable: num(tm.billable_quantity), verified: num(tm.verified_count) })
          : t('noteCalc', { qty: num(tm.billable_quantity), price: money(tm.unit_price, cur) })) : undefined,
        benefits: (s.benefits?.[o.tier_key] ?? []).map((k: string) => labelText(L, 'capability', k)),
        recommended: s.recommended_tier_key === o.tier_key,
      }
    })
  }
  if (s?.org_type === 'centre') {
    return opts.map(o => ({
      key: o.plan_key, name: o.label, free: o.plan_key === 'centre_free',
      capacity: t('capCentre', { n: num(o.capacity) }),
      eligible: o.plan_key === 'centre_free' ? false : !!o.eligible && !!o.purchasable,
      reasons: o.plan_key === 'centre_free' ? [t('reasonFree')] : exceeded(o),
      prices: { monthly: o.monthly != null ? Number(o.monthly) : null, quarterly: o.quarterly != null ? Number(o.quarterly) : null, annual: o.annual != null ? Number(o.annual) : null },
      benefits: (s.benefits?.centre ?? []).map((k: string) => labelText(L, 'feature', k)),
      recommended: s.recommended?.plan_key === o.plan_key,
    }))
  }
  return opts.filter(o => o.plan_key !== 'free').map(o => ({
    key: o.plan_key, name: o.label, capacity: t('capK12', { n: num(o.capacity) }),
    eligible: !!o.eligible && !!o.purchasable && s.checkout_enabled !== false,
    reasons: exceeded(o),
    prices: { termly: Number(o.termly_price), annual: Number(o.annual_price) },
    benefits: (s.benefits?.[o.plan_key] ?? []).map((k: string) => labelText(L, 'feature', k)),
    recommended: s.recommended?.plan_key === o.plan_key,
  }))
}

function toCards(s: any, t: any, L: any, money: ReturnType<typeof makeMoney>, locale: string): Card[] {
  const seen = new Set<string>()
  return buildCards(s, t, L, money, locale).filter(c => {
    if (seen.has(c.key)) {
      if (process.env.NODE_ENV !== 'production') console.warn(`[billing wizard] Duplicate plan key ignored: ${c.key}`)
      return false
    }
    seen.add(c.key)
    return true
  })
}

export default function BillingWizardPage() {
  const tx = useTx('auto.dashboardSettingsBillingWizardPage')
  const t = useTranslations('wiz')
  const L = useTranslations('billLabels')
  const locale = useLocale()
  const money = makeMoney(locale)
  const dloc = locale === 'en' ? 'en-NG' : locale
  const router = useRouter()
  const supabase = createClient()
  const [orgId, setOrgId] = useState<string | null>(null)
  const [state, setState] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [cycle, setCycle] = useState<Cycle>('termly')
  const [selected, setSelected] = useState<string | null>(null)
  const [provider, setProvider] = useState('')
  const [busy, setBusy] = useState(false)
  const [autoMsg, setAutoMsg] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    const auto = await (supabase as any).rpc('auto_set_tertiary_plan', { p_org_id: id, p_force: true })
    if (auto?.data && auto.data.ok === false) setAutoMsg(String(auto.data.message ?? '')); else setAutoMsg(null)
    const { data, error } = await supabase.rpc('get_billing_wizard_state', { p_org_id: id })
    if (error) { setError(error.message); return }
    setState(data)
    if (data?.org_type === 'school') { router.replace('/settings/billing/upgrade'); return }
    setProvider(p => (p && (data.gateways ?? []).includes(p)) ? p : (data.gateways?.[0] ?? ''))
    setCycle(c => (data.cycles ?? ['termly', 'annual']).includes(c) ? c : (data.cycles?.[0] ?? 'termly'))
  }, [router, supabase])

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
      if (!profile?.organization_id) { setError(t('onlyInst')); return }
      setOrgId(profile.organization_id)
      await load(profile.organization_id)
    })()
  }, [load, supabase])

  if (error) return <div className="card p-6 text-sm text-red-700">{error}</div>
  if (!state) return <div className="p-8 flex items-center gap-2 text-sm text-ink-muted"><Loader2 size={16} className="animate-spin" /> {t('loading')}</div>

  const sum = state.student_summary ?? {}
  const cur = state.currency ?? 'NGN'
  const cards = toCards(state, t, L, money, locale)
  const uniCount = Number(sum.billable_count ?? 0)
  const autoKey: string | null = state.org_type === 'university'
    ? ((state.options ?? []).find((o: any) => !o.is_custom && uniCount >= Number(o.min_students) && (o.max_students == null || uniCount <= Number(o.max_students)))?.tier_key ?? null)
    : null
  const sel = cards.find(c => c.key === (state.org_type === 'university' ? autoKey : selected)) ?? null
  const amount = sel ? sel.prices[cycle] ?? null : null
  const blocking: any[] = sum.blocking ?? []
  const warnings: any[] = sum.warnings ?? []
  const ready = state.readiness ?? {}
  const isCentre = state.org_type === 'centre'
  const calendarOk = isCentre || (ready.has_current_term && ready.term_dates_set && ready.term_open && (cycle !== 'annual' || ready.session_dates_set))
  const paid = state.entitlement?.status === 'paid' || (state.entitlement?.plan && state.entitlement.plan !== 'free' && state.entitlement?.status === 'active')
  const canPay = !!sel && sel.eligible && amount != null && !!provider && calendarOk && state.can_quote && !busy
  const b = (c: any) => <strong>{c}</strong>
  const cycleName = (c: string) => t(`cycle.${c}`)

  async function pay() {
    if (!sel || amount == null || !orgId) return
    setBusy(true)
    try {
      const tertiary = state.org_type === 'university'
      if (tertiary) {
        const { error } = await supabase.rpc('set_tertiary_plan', { p_org_id: orgId, p_tier_key: sel.key, p_billing_cycle: cycle })
        if (error) throw new Error(error.message)
      }
      const url = tertiary ? '/api/tertiary/billing/initiate' : isCentre ? '/api/billing/centre/initiate' : '/api/billing/k12/initiate'
      const res = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tertiary ? { provider, expectedAmount: amount } : { plan: sel.key, cycle, provider, expectedAmount: amount }),
      })
      const data = await res.json()
      if (res.status === 409) { toast.error(data.error); await load(orgId); return }
      if (data.paymentLink) { window.location.href = data.paymentLink; return }
      toast.error(data.error ?? t('errStart'))
    } catch (e: any) { toast.error(e.message ?? t('errStart')) }
    finally { setBusy(false) }
  }

  async function cancelPending() {
    if (!orgId) return
    const { error } = state.org_type === 'university'
      ? await supabase.rpc('cancel_tertiary_payment_quote', { p_quote_id: state.pending_quote.id })
      : isCentre ? await supabase.rpc('cancel_centre_payment_quote', { p_org_id: orgId })
      : await supabase.rpc('cancel_k12_payment_quote', { p_org_id: orgId })
    if (error) toast.error(error.message); else { toast.success(t('cancelled')); await load(orgId) }
  }

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{isCentre ? t('subLearners') : t('subStudents')}</p>
      </div>
      {state.is_test_org && <div className="card p-3 text-xs bg-amber-50 border-amber-200 text-amber-800">{t('testOrg')}</div>}
      {paid && <div className="card p-3 text-sm flex items-center gap-2"><CheckCircle2 size={16} className="text-green-600" />
        {state.entitlement?.expires_at ? t('paidUntil', { date: new Date(state.entitlement.expires_at).toLocaleDateString(dloc) }) : t('paid')}</div>}
      {state.pilot && <div className="card p-3 text-sm">{t('pilot', { end: new Date(state.pilot.ends_at).toLocaleDateString(dloc), open: new Date(state.pilot.options_open_from).toLocaleDateString(dloc) })}</div>}
      {state.status_message && <div className="card p-4 text-sm text-ink">{state.status_message}</div>}

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">{isCentre ? t('step1Learners') : t('step1Students')}</h2>
        <p className="text-sm text-ink">
          {t.rich('counted', { b: (c) => <span className="text-2xl font-bold">{c}</span>, count: Number(sum.billable_count ?? 0).toLocaleString(locale), total: Number(sum.total_records ?? 0).toLocaleString(locale) })}
        </p>
        {Object.keys(sum.excluded ?? {}).length > 0 && (
          <p className="text-xs text-ink-muted">{t('notCounted', { items: Object.entries(sum.excluded).map(([k, v]) => `${labelText(L, 'excluded', k)} (${v})`).join(', ') })}</p>)}
        {blocking.map((x, i) => (
          <div key={i} className="flex items-start gap-2 text-sm text-red-700"><AlertTriangle size={14} className="mt-0.5" />
            <span>{t('fix', { count: x.count ?? x.groups?.length ?? 0, issue: labelText(L, 'issue', x.code) })} <Link href="/students" className="underline">{t('reviewStudents')}</Link></span></div>))}
        {warnings.map((w, i) => <div key={i} className="text-xs text-amber-700">{t('note', { count: w.count ?? 0, issue: labelText(L, 'issue', w.code) })}</div>)}
        {state.no_billable_students && <p className="text-sm text-ink-muted">{t('enrollFirst')}</p>}
        {!calendarOk && <p className="text-xs text-amber-700">{t.rich(cycle === 'annual' ? 'calendarAnnual' : 'calendar', { a: (c) => <Link href="/settings/academic" className="underline">{c}</Link> })}</p>}
      </section>

      <section className="card p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-semibold text-sm text-ink">{state.billing?.currency ? t('step2Cur', { cur: state.billing.currency }) : t('step2')}</h2>
          <div className="flex gap-1 text-xs">
            {(state.cycles ?? ['termly', 'annual']).map((c: Cycle) => (
              <button key={c} onClick={() => setCycle(c)} className={`px-2 py-0.5 rounded ${cycle === c ? 'bg-brand-500 text-white' : 'bg-surface-100 text-ink-muted'}`}>{cycleName(c)}</button>))}
          </div>
        </div>
        {state.org_type === 'university' && (
          <p className="text-sm text-ink">{tx('yourPlanIsSetAutomatically')} <strong>{uniCount.toLocaleString(locale)}</strong> {tx('students')}{sel ? <>{tx('soYouAreOn')} <strong>{sel.name}</strong></> : ''}{tx('youDoNotNeedTo')}</p>
        )}
        {state.org_type === 'university' && autoMsg && (
          <p className="text-xs text-amber-700">{autoMsg}</p>
        )}
        {(state.custom_required || state.band_pending) && (
          <p className="text-sm text-ink">{t.rich(isCentre ? 'customLearners' : 'customStudents', { count: Number(sum.billable_count).toLocaleString(locale), a: (c) => <Link href="/school-support" className="underline">{c}</Link> })}</p>)}
        <div className="grid md:grid-cols-2 gap-3">
          {cards.map(c => (
            <button key={c.key} disabled={!c.eligible || state.org_type === 'university'} onClick={() => { if (state.org_type !== 'university') setSelected(c.key) }}
              className={`text-left border rounded-lg p-4 flex flex-col gap-2 ${(state.org_type === 'university' ? sel?.key : selected) === c.key ? 'border-brand-500 ring-1 ring-brand-500' : 'border-surface-200'} ${(state.org_type === 'university' ? c.key === sel?.key : c.eligible) ? '' : 'opacity-60 cursor-not-allowed'}`}>
              <div className="flex items-center justify-between"><span className="font-medium text-ink">{c.name}</span>{c.recommended && <span className="badge badge-blue text-[10px]">{t('recommended')}</span>}</div>
              <div className="text-xs text-ink-muted">{c.capacity}</div>
              <div className="text-xl font-bold text-ink">{c.free ? t('free') : money((c.rates ?? c.prices)[cycle], cur)}{!c.free && <span className="text-xs font-normal text-ink-muted"> / {t(`unit.${cycle}`)}</span>}</div>
              {c.note && <div className="text-xs text-ink-muted">{c.note}</div>}
              {c.reasons.map((r, i) => <div key={i} className="text-xs text-red-600">{r}</div>)}
              {c.benefits.length > 0 && <ul className="text-xs text-ink-muted list-disc list-inside">{c.benefits.map((x, i) => <li key={`${x}-${i}`}>{x}</li>)}</ul>}
            </button>))}
        </div>
        {state.support_policy && <p className="text-xs text-ink-muted">{state.support_policy}</p>}
      </section>

      {state.pending_quote && (
        <div className="card p-3 text-sm flex items-center justify-between gap-3 flex-wrap">
          <span>{t.rich('pending', { b, amount: money(Number(state.pending_quote.amount_due), state.pending_quote.currency), time: new Date(state.pending_quote.expires_at).toLocaleTimeString(dloc) })}</span>
          <button onClick={cancelPending} className="btn-secondary btn-sm btn">{t('cancelIt')}</button>
        </div>)}

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">{t('step3')}</h2>
        {sel && amount != null ? (
          <>
            <div className="text-sm text-ink">{t.rich('summary', { b, plan: sel.name, cycle: cycleName(cycle).toLowerCase(), amount: money(amount, cur), currency: cur === 'USD' ? t('usdName') : t('ngnName') })}</div>
            <p className="text-xs text-ink-muted">{t('lock', { what: isCentre ? t('whatLearners') : t('whatStudents'), period: isCentre ? t('periodCentre') : t('periodCalendar') })}</p>
            <p className="text-xs text-ink-muted">{t('tax')}</p>
            {(state.gateways ?? []).length === 0
              ? <p className="text-sm text-red-700">{t('noGateway')}</p>
              : <div className="flex gap-4">{(state.gateways as string[]).map(g => (
                  <label key={g} className="flex items-center gap-2 text-sm capitalize"><input type="radio" name="gw" checked={provider === g} onChange={() => setProvider(g)} /> {g}</label>))}</div>}
            <button onClick={pay} disabled={!canPay} className="btn-primary btn w-fit disabled:opacity-50">{busy ? <Loader2 size={14} className="animate-spin" /> : t('confirmPay', { amount: money(amount, cur) })}</button>
          </>
        ) : <p className="text-sm text-ink-muted">{t('chooseAbove')}</p>}
        <Link href="/settings/billing/receipts" className="text-xs underline text-ink-muted w-fit">{t('receipts')}</Link>
      </section>
    </div>
  )
}