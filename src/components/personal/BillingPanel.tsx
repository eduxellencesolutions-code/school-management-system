import { getLocale, getTranslations } from 'next-intl/server'

type Loose = { from: (t: string) => any; rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

const SYMBOL: Record<string, string> = { NGN: '\u20a6', USD: '$' }

export default async function BillingPanel({ c, kind }: { c: Loose; kind: 'solo_lecturer' | 'student' }) {
  const t = await getTranslations('billingPanel')
  const locale = await getLocale()
  const { data: opts } = await c.rpc('get_personal_price_options')
  const { data: ents } = await c.from('personal_entitlements').select('id, period_key, period_label, amount, currency, granted_at, status').order('granted_at', { ascending: false })
  const unit = kind === 'solo_lecturer' ? t('unitSolo') : t('unitStudent')
  const what = kind === 'solo_lecturer' ? t('whatSolo') : t('whatStudent')
  const price = opts?.available ? `${SYMBOL[opts.currency] ?? ''}${Number(opts.price.charge).toLocaleString()} / ${unit}` : null

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle', { what })}</p>
      </div>
      <div className="card p-5 text-sm flex flex-col gap-2">
        <p className="font-semibold text-ink">{price ?? t('priceNotAvailable')}</p>
        {!opts?.available && opts?.billing?.message && <p className="text-ink-muted">{opts.billing.message}</p>}
        {!opts?.available && opts?.message && <p className="text-ink-muted">{opts.message}</p>}
        <ul className="list-disc list-inside text-ink-muted text-xs flex flex-col gap-0.5">
          <li>{t('bullet1', { unit })}</li>
          <li>{t('bullet2', { unit })}</li>
          <li>{t('bullet3', { unit })}</li>
        </ul>
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-3">{t('paidPeriods')}</h2>
        <ul className="text-sm flex flex-col gap-1">
          {((ents ?? []) as any[]).map(e => (
            <li key={e.id}>
              {e.period_label ?? e.period_key.slice(0, 8)}: {SYMBOL[e.currency] ?? ''}{Number(e.amount).toLocaleString()} {t('paidOn')} {new Date(e.granted_at).toLocaleDateString(locale)}{e.status === 'revoked' ? ` ${t('revoked')}` : ''}
            </li>
          ))}
          {((ents ?? []) as any[]).length === 0 && <li className="text-ink-faint">{t('none')}</li>}
        </ul>
      </div>
    </div>
  )
}