'use client'
// FILE: src/app/(dashboard)/settings/centre-setup/page.tsx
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
const GUIDE: Record<string, string> = {
  programmes: 'A training programme is the course of study a learner completes, such as a trade or certificate.',
  modules: 'Modules are the units inside a programme. Each is taught and assessed separately.',
  trainers: 'Every module needs a trainer who can enter its assessment scores.',
  batches: 'A batch is a group of learners starting a programme together.',
  enrolments: 'Enrol learners into a programme and place them in a batch.',
  assessment: 'Record practical and module scores. Marking a score final locks it for completion.',
  completions: 'Confirm completion when a learner meets the programme requirements, then issue the completion record.',
  staff: 'Invite trainers and staff with a code, then assign their roles.',
  billing: 'Setup is free. Scores, completions and certificates need an active paid plan.',
}
const ORDER = ['programmes', 'modules', 'trainers', 'batches', 'enrolments', 'assessment', 'completions', 'staff', 'billing']

export default function CentreSetupPage() {
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('get_centre_setup').then(({ data, error }) => { if (error) setErr(error.message); else setD(data as Row) })
  }, [supabase])

  if (err) return <p className="text-sm text-red-700">{err}</p>
  if (!d) return <p className="text-sm text-ink-muted">Checking your centre setup...</p>
  const s = d.summary
  const items: Row[] = [...d.items].sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key))

  return (
    <div className="max-w-3xl flex flex-col gap-5">
      <div>
        <h1 className="page-title mb-1">Training centre setup</h1>
        <p className="page-subtitle">{s.operational ? 'Your centre is set up and its plan is active.' : s.configuration_complete ? 'Your configuration is complete. A paid plan is needed to unlock scores and completions.' : 'Work through these steps to get your centre ready to train learners.'}</p>
      </div>
      <p className="text-sm text-ink"><strong>{s.required_complete} of {s.required_total}</strong> required steps complete. Optional steps never block you.</p>
      <ol className="flex flex-col gap-2">
        {items.map((it, i) => {
          const l = LABEL[it.status] ?? LABEL.optional
          return (
            <li key={it.key} className="card p-4 flex items-start gap-3">
              <span className="w-6 h-6 shrink-0 rounded-full bg-surface-100 text-xs font-semibold text-ink flex items-center justify-center">{i + 1}</span>
              <div className="flex-1">
                <p className="text-sm font-medium text-ink">{it.title} <span className="text-xs font-normal text-ink-muted">{it.required ? 'Required' : 'Optional, can be done later'}</span></p>
                <p className="text-xs text-ink-muted">{GUIDE[it.key]}</p>
                <p className="text-sm text-ink-muted mt-1">{it.detail}</p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className={`text-xs rounded-full px-2 py-0.5 ${l.cls}`}>{l.text}</span>
                {it.href && <Link href={it.href} className="text-xs font-medium underline">Open</Link>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
