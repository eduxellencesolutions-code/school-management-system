'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations as useTx } from 'next-intl'

type Step = { key: string; title: string; why: string; detail: string | null; route: string; required: boolean; skipped: boolean }
type Progress = { applicable: boolean; label?: string; percent?: number; doneCount?: number; total?: number; remaining?: Step[] }

export default function SetupProgressPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const tx = useTx('auto.dashboardSettingsAiSetupSetupProgressPanel')
  const [p, setP] = useState<Progress | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/ai-setup/progress', { cache: 'no-store' })
      const j = await res.json()
      setP(j.ok ? j : null)
    } catch {
      setP(null)
    }
  }, [])

  useEffect(() => { void load() }, [load, refreshKey])

  if (!p || !p.applicable) return null
  const remaining = p.remaining ?? []

  return (
    <div className="card p-4 flex flex-col gap-3 text-sm">
      <div>
        <h2 className="font-semibold text-ink">{remaining.length === 0 ? tx('setupIsComplete') : tx('whatSLeftToFinish')}</h2>
        <p className="text-xs text-ink-muted mt-0.5">{p.percent}{tx('done')}{p.doneCount} {tx('of')} {p.total} {tx('stepsThisUpdatesByItself')}</p>
      </div>
      <div className="h-2 rounded bg-surface-100">
        <div className="h-2 rounded bg-brand-500" style={{ width: `${p.percent ?? 0}%` }} />
      </div>
      {remaining.map((s) => (
        <div key={s.key} className="border-t border-surface-100 pt-2">
          <p className="font-medium text-ink">
            {s.title} <span className="text-xs font-normal text-ink-muted">{s.skipped ? tx('skippedForNow') : s.required ? tx('required') : tx('optional')}</span>
          </p>
          <p className="text-xs text-ink-muted mt-0.5">{s.detail ?? s.why}</p>
          <Link href={s.route} className="text-xs font-medium text-brand-500 hover:underline mt-1 inline-block">{tx('openThisStep')}</Link>
        </div>
      ))}
    </div>
  )
}