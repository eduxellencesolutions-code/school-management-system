'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

const LABEL: Record<string, string> = {
  readiness: 'Term readiness review',
  results_review: 'Final results review',
  close_term: 'Term closure',
  archive: 'Archive',
  next_term: 'New term setup',
  session_review: 'Session closure',
  new_session: 'New session setup',
  promotion: 'Student promotion',
  first_term: 'First term setup',
  activate: 'Final activation',
}
const STATUS: Record<string, string> = { completed: 'Completed', in_progress: 'In progress', pending: 'Pending', needs_attention: 'Needs attention', optional: 'Optional' }

export default function TransitionProgress() {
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
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">Academic Transition Progress: {tr.percent ?? 0}%</p>
        <Link href="/term-closure" className="text-sm font-medium underline">Continue</Link>
      </div>
      <div className="mt-2 h-2 w-full rounded bg-slate-100"><div className="h-2 rounded bg-slate-900" style={{ width: `${tr.percent ?? 0}%` }} /></div>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {((tr.steps ?? []) as any[]).map((s) => (
          <li key={s.key} className="text-xs text-slate-600">{LABEL[s.key] ?? s.key}: {STATUS[s.status] ?? s.status}</li>
        ))}
      </ul>
    </div>
  )
}