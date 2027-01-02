'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useTranslations } from 'next-intl'

const STEP_KEYS = ['readiness', 'results_review', 'close_term', 'archive', 'next_term', 'session_review', 'new_session', 'promotion', 'first_term', 'activate'] as const
const STATUS_KEYS = ['completed', 'in_progress', 'pending', 'needs_attention', 'optional'] as const

export default function TransitionProgress() {
  const t = useTranslations('transition')
  const [tr, setTr] = useState<any>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      const { data, error } = await createClient().rpc('get_academic_transition')
      if (alive && !error) setTr(data)
    })()
    return () => { alive = false }
  }, [])

  if (!tr?.exists || tr.status !== 'in_progress') return null

  const stepLabel = (key: string) =>
    (STEP_KEYS as readonly string[]).includes(key) ? t(`steps.${key}` as any) : key
  const statusLabel = (status: string) =>
    (STATUS_KEYS as readonly string[]).includes(status) ? t(`status.${status}` as any) : status

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">{t('heading', { percent: tr.percent ?? 0 })}</p>
        <Link href="/term-closure" className="text-sm font-medium underline">{t('continue')}</Link>
      </div>
      <div className="mt-2 h-2 w-full rounded bg-slate-100"><div className="h-2 rounded bg-slate-900" style={{ width: `${tr.percent ?? 0}%` }} /></div>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {((tr.steps ?? []) as any[]).map((s) => (
          <li key={s.key} className="text-xs text-slate-600">{stepLabel(s.key)}: {statusLabel(s.status)}</li>
        ))}
      </ul>
    </div>
  )
}