'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

type Step = { key: string; title: string; why: string; detail: string | null; route: string; required: boolean; skipped: boolean }
type Progress = { applicable: boolean; label?: string; percent?: number; doneCount?: number; total?: number; remaining?: Step[] }

export default function SetupProgressPanel({ refreshKey = 0 }: { refreshKey?: number }) {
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
        <h2 className="font-semibold text-ink">{remaining.length === 0 ? 'Setup is complete' : "What's left to finish setup"}</h2>
        <p className="text-xs text-ink-muted mt-0.5">{p.percent}% done ({p.doneCount} of {p.total} steps). This updates by itself as you add records.</p>
      </div>
      <div className="h-2 rounded bg-surface-100">
        <div className="h-2 rounded bg-brand-500" style={{ width: `${p.percent ?? 0}%` }} />
      </div>
      {remaining.map((s) => (
        <div key={s.key} className="border-t border-surface-100 pt-2">
          <p className="font-medium text-ink">
            {s.title} <span className="text-xs font-normal text-ink-muted">{s.skipped ? 'Skipped for now' : s.required ? 'Required' : 'Optional'}</span>
          </p>
          <p className="text-xs text-ink-muted mt-0.5">{s.detail ?? s.why}</p>
          <Link href={s.route} className="text-xs font-medium text-brand-500 hover:underline mt-1 inline-block">Open this step</Link>
        </div>
      ))}
    </div>
  )
}