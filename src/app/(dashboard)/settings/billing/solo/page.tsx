'use client'
import { useCallback, useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import SoloSeatPanel from '@/components/billing/SoloSeatPanel'

export default function SoloBillingPage() {
  const t = useTranslations('solo')
  const locale = useLocale()
  const nf = (cur: string) => (cur === 'USD' ? 'en-US' : locale === 'en' ? 'en-NG' : locale)
  const money = (n: number, cur: string) => new Intl.NumberFormat(nf(cur), { style: 'currency', currency: cur }).format(n)
  const countryName = (code: string) => { try { return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? '' } catch { return '' } }

  const supabase = createClient()
  const [opts, setOpts] = useState<any>(null)
  const [country, setCountry] = useState('')
  const [cycle, setCycle] = useState<'termly' | 'annual'>('annual')
  const [provider, setProvider] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_solo_plan_options')
    if (error) { toast.error(error.message); return }
    setOpts(data); setProvider(p => p || data?.billing?.gateways?.[0] || '')
  }, [])
  useEffect(() => { load() }, [load])

  async function declare() {
    if (!window.confirm(t('confirmCountry', { code: country.toUpperCase(), name: countryName(country.toUpperCase()) }))) return
    const { error } = await supabase.rpc('set_my_billing_country', { p_country: country })
    if (error) toast.error(error.message); else { toast.success(t('recorded')); load() }
  }
  async function pay() {
    const calc = opts[cycle]
    setBusy(true)
    const res = await fetch('/api/billing/solo/initiate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cycle, provider, expectedAmount: Number(calc.charge) }) })
    const data = await res.json(); setBusy(false)
    if (res.status === 409) { toast.error(data.error); load(); return }
    if (data.paymentLink) window.location.href = data.paymentLink; else toast.error(data.error ?? t('errCheckout'))
  }

  if (!opts) return <div className="p-8 flex items-center gap-2 text-sm text-ink-muted"><Loader2 size={16} className="animate-spin" /> {t('loading')}</div>
  const b = opts.billing
  return (
    <div className="max-w-xl flex flex-col gap-4">
      <h1 className="page-title">{t('title')}</h1>
      {b?.blocked_reason === 'country_missing' && (
        <div className="card p-4 flex flex-col gap-2 text-sm">
          <p>{b.message}</p>
          <div className="flex gap-2 items-center">
            <input className="input w-24" maxLength={2} placeholder="NG" value={country} onChange={e => setCountry(e.target.value.toUpperCase())} />
            <span className="text-xs text-ink-muted">{countryName(country) || t('codeHelp')}</span>
            <button onClick={declare} disabled={country.length !== 2} className="btn-primary btn-sm btn">{t('confirm')}</button>
          </div>
        </div>)}
      {b && !b.ready && b.blocked_reason !== 'country_missing' && <div className="card p-4 text-sm">{b.message}</div>}
      {b?.ready && !opts.available && <div className="card p-4 text-sm">{opts.message}</div>}
      <SoloSeatPanel />
      {b?.ready && opts.available && (
        <div className="card p-5 flex flex-col gap-3 text-sm">
          <p className="text-xs text-ink-muted">{t('billingLine', { country: b.country, currency: b.currency === 'USD' ? t('usd') : t('ngn') })}</p>
          {(['termly', 'annual'] as const).map(c => (
            <label key={c} className={`border rounded p-3 flex flex-col gap-1 cursor-pointer ${cycle === c ? 'border-brand-500' : 'border-surface-200'}`}>
              <span className="flex gap-2 items-center"><input type="radio" checked={cycle === c} onChange={() => setCycle(c)} />
                <b>{c === 'annual' ? t('perYear') : t('perTerm')}</b> · {money(Number(opts[c].charge), opts.currency)}</span>
              {opts[c].adjusted && <span className="text-xs text-amber-700">{t('adjusted', { calc: money(Number(opts[c].calculated), opts.currency), min: money(Number(opts[c].minimum), opts.currency), charge: money(Number(opts[c].charge), opts.currency) })}</span>}
            </label>))}
          <div className="flex gap-4">{(b.gateways as string[]).map(g => (
            <label key={g} className="flex gap-2 capitalize"><input type="radio" name="gw" checked={provider === g} onChange={() => setProvider(g)} /> {g}</label>))}</div>
          {b.currency === 'USD' && <p className="text-xs text-ink-muted">{t('usdNote')}</p>}
          <button onClick={pay} disabled={busy || !provider} className="btn-primary btn w-fit disabled:opacity-50">{busy ? <Loader2 size={14} className="animate-spin" /> : t('pay', { amount: money(Number(opts[cycle].charge), opts.currency) })}</button>
        </div>)}
    </div>
  )
}
