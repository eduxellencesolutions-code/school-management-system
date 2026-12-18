'use client'
import { useEffect, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

export default function ReceiptsPage() {
  const t = useTranslations('receipts')
  const locale = useLocale()
  const supabase = createClient()
  const [rows, setRows] = useState<any[]>([])
  const money = (n: any, cur: string) =>
    new Intl.NumberFormat(cur === 'USD' ? 'en-US' : locale === 'en' ? 'en-NG' : locale, { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(Number(n))
  const day = (d: string) => new Date(d).toLocaleDateString(locale === 'en' ? 'en-NG' : locale)
  useEffect(() => {
    supabase.rpc('get_my_receipts').then(({ data, error }) => { if (error) toast.error(error.message); else setRows(data ?? []) })
  }, [])
  return (
    <div className="max-w-3xl flex flex-col gap-4">
      <h1 className="page-title">{t('title')}</h1>
      {rows.length === 0 && <div className="card p-4 text-sm text-ink-muted">{t('none')}</div>}
      {rows.map(r => (
        <div key={r.id} className="card p-5 text-sm flex flex-col gap-1 print:break-inside-avoid">
          <div className="flex justify-between"><b>{r.receipt_number}</b><span>{day(r.issued_at)}</span></div>
          <div>{r.account_name}{r.billing_country ? ` · ${r.billing_country}` : ''}{r.tax_id ? ` · ${t('taxId', { id: r.tax_id })}` : ''}</div>
          <div>{r.description}{r.period_start ? ` · ${t('period', { start: r.period_start, end: r.period_end })}` : ''}</div>
          {r.tax_applied && <div>{t('vat', { net: money(r.net_amount, r.currency), rate: r.tax_rate, tax: money(r.tax_amount, r.currency) })}</div>}
          <div className="text-base font-semibold">{t('total', { amount: money(r.amount_paid, r.currency) })}</div>
          <div className="text-xs text-ink-muted">{r.tax_note}</div>
          <button onClick={() => window.print()} className="btn-secondary btn-sm btn w-fit mt-2 print:hidden">{t('print')}</button>
        </div>))}
    </div>
  )
}