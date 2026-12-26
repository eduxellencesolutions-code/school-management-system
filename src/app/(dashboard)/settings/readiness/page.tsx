'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const ORDER = ['incomplete', 'needs_attention', 'locked', 'optional', 'complete']

export default function ReadinessPage() {
  const t = useTranslations('readinessPage')
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('get_institution_readiness').then(({ data, error }) => {
      if (error) setErr(error.message)
      else setD(data as Row)
    })
  }, [supabase])

  if (err) return <p className="text-sm text-red-700">{err}</p>
  if (!d) return <p className="text-sm text-ink-muted">{t('checking')}</p>

  const s = d.summary
  const items: Row[] = [...d.items].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
  const headline = s.operational ? t('headlineOperational')
    : s.configuration_complete ? t('headlineConfigComplete')
    : t('headlineNotReady')

  return (
    <div className="max-w-3xl flex flex-col gap-5">
      <div>
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{headline}</p>
      </div>
      <p className="text-sm text-ink">
        <strong>{t('requiredProgress', { complete: s.required_complete, total: s.required_total })}</strong>
      </p>
      <ul className="flex flex-col gap-2">
        {items.map((it) => {
          const labelKey = it.status === 'needs_attention' ? 'needsAttention' : it.status
          return (
            <li key={it.key} className="card p-4 flex items-start gap-3">
              <span className={`text-xs rounded-full px-2 py-0.5 shrink-0 ${
                it.status === 'complete' ? 'bg-green-50 text-green-700'
                : it.status === 'incomplete' ? 'bg-red-50 text-red-700'
                : it.status === 'needs_attention' ? 'bg-amber-50 text-amber-800'
                : it.status === 'locked' ? 'bg-blue-50 text-blue-700'
                : 'bg-surface-100 text-ink-muted'
              }`}>
                {t(`labels.${labelKey}`)}
              </span>
              <div className="flex-1">
                <p className="text-sm font-medium text-ink">
                  {it.title} <span className="text-xs font-normal text-ink-muted">
                    {it.required ? t('required') : t('optional')}
                  </span>
                </p>
                <p className="text-sm text-ink-muted">{it.detail}</p>
              </div>
              {it.status !== 'complete' && it.href && (
                <Link href={it.href} className="text-xs font-medium underline shrink-0">{t('open')}</Link>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}