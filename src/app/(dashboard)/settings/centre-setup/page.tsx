'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const ORDER = ['programmes', 'modules', 'trainers', 'batches', 'enrolments', 'assessment', 'completions', 'staff', 'billing']

export default function CentreSetupPage() {
  const t = useTranslations('centreSetupPage')
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('get_centre_setup').then(({ data, error }) => {
      if (error) setErr(error.message)
      else setD(data as Row)
    })
  }, [supabase])

  if (err) return <p className="text-sm text-red-700">{err}</p>
  if (!d) return <p className="text-sm text-ink-muted">{t('checking')}</p>

  const s = d.summary
  const items: Row[] = [...d.items].sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key))
  const status = s.operational ? t('statusActive')
    : s.configuration_complete ? t('statusConfigComplete')
    : t('statusIncomplete')

  return (
    <div className="max-w-3xl flex flex-col gap-5">
      <div>
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{status}</p>
      </div>
      <p className="text-sm text-ink">
        <strong>{t('requiredProgress', { complete: s.required_complete, total: s.required_total })}</strong>
      </p>
      <ol className="flex flex-col gap-2">
        {items.map((it, i) => {
          const labelKey = it.status === 'needs_attention' ? 'needsAttention' : it.status
          return (
            <li key={it.key} className="card p-4 flex items-start gap-3">
              <span className="w-6 h-6 shrink-0 rounded-full bg-surface-100 text-xs font-semibold text-ink flex items-center justify-center">{i + 1}</span>
              <div className="flex-1">
                <p className="text-sm font-medium text-ink">
                  {it.title} <span className="text-xs font-normal text-ink-muted">
                    {it.required ? t('required') : t('optionalLater')}
                  </span>
                </p>
                <p className="text-xs text-ink-muted">{t(`guides.${it.key}`)}</p>
                <p className="text-sm text-ink-muted mt-1">{it.detail}</p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className={`text-xs rounded-full px-2 py-0.5 ${
                  it.status === 'complete' ? 'bg-green-50 text-green-700'
                  : it.status === 'incomplete' ? 'bg-red-50 text-red-700'
                  : it.status === 'needs_attention' ? 'bg-amber-50 text-amber-800'
                  : it.status === 'locked' ? 'bg-blue-50 text-blue-700'
                  : 'bg-surface-100 text-ink-muted'
                }`}>
                  {t(`labels.${labelKey}`)}
                </span>
                {it.href && <Link href={it.href} className="text-xs font-medium underline">{t('open')}</Link>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}