'use client'
// FILE: src/app/(dashboard)/settings/readiness/page.tsx
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const LABEL: Record<string, { text: string; cls: string }> = {
  complete: { text: 'Complete', cls: 'bg-green-50 text-green-700' },
  incomplete: { text: 'Incomplete', cls: 'bg-red-50 text-red-700' },
  needs_attention: { text: 'Needs attention', cls: 'bg-amber-50 text-amber-800' },
  optional: { text: 'Optional', cls: 'bg-surface-100 text-ink-muted' },
  locked: { text: 'Locked pending subscription', cls: 'bg-blue-50 text-blue-700' },
}
const ORDER = ['incomplete', 'needs_attention', 'locked', 'optional', 'complete']

export default function ReadinessPage() {
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('get_institution_readiness').then(({ data, error }) => { if (error) setErr(error.message); else setD(data as Row) })
  }, [supabase])

  if (err) return <p className="text-sm text-red-700">{err}</p>
  if (!d) return <p className="text-sm text-ink-muted">Checking your configuration...</p>
  const s = d.summary
  const items: Row[] = [...d.items].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
  const headline = s.operational ? 'Your institution is configured and its plan is active.'
    : s.configuration_complete ? 'Your academic configuration is complete. A paid plan is needed before results, attendance, review and portals unlock.'
    : 'Your institution is not ready for operational use yet.'

  return (
    <div className="max-w-3xl flex flex-col gap-5">
      <div>
        <h1 className="page-title mb-1">Configuration readiness</h1>
        <p className="page-subtitle">{headline}</p>
      </div>
      <p className="text-sm text-ink"><strong>{s.required_complete} of {s.required_total}</strong> required checks are complete. Optional checks never block readiness.</p>
      <ul className="flex flex-col gap-2">
        {items.map((it) => {
          const l = LABEL[it.status] ?? LABEL.optional
          return (
            <li key={it.key} className="card p-4 flex items-start gap-3">
              <span className={`text-xs rounded-full px-2 py-0.5 shrink-0 ${l.cls}`}>{l.text}</span>
              <div className="flex-1">
                <p className="text-sm font-medium text-ink">{it.title} <span className="text-xs font-normal text-ink-muted">{it.required ? 'Required' : 'Optional'}</span></p>
                <p className="text-sm text-ink-muted">{it.detail}</p>
              </div>
              {it.status !== 'complete' && it.href && <Link href={it.href} className="text-xs font-medium underline shrink-0">Open</Link>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
