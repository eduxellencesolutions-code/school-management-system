'use client'

import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

type Cls = { id: string; name: string }
type Done = { class: string; term: string; active_students: number; notified: boolean }
type Existing = { status: string; count: number }

const STATUS: Record<string, string> = {
  submitted: 'Submitted. Waiting for school administration',
  returned: 'Returned for correction',
  paid: 'Payment confirmed',
  generated: 'Results generated',
  cancelled: 'Cancelled',
}

export default function SubmitClassPanel({ classes }: { classes: Cls[] }) {
  const supabase: any = createClient()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [done, setDone] = useState<Record<string, Done>>({})
  const [existing, setExisting] = useState<Record<string, Existing>>({})

  useEffect(() => {
    if (classes.length === 0) return
    supabase
      .from('result_generation_requests')
      .select('group_id, status, active_student_count, submitted_at')
      .in('group_id', classes.map((c) => c.id))
      .order('submitted_at', { ascending: true })
      .then(({ data }: any) => {
        const m: Record<string, Existing> = {}
        for (const r of data ?? []) m[r.group_id] = { status: r.status, count: r.active_student_count }
        setExisting(m)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submit(c: Cls) {
    setBusyId(c.id)
    const { data, error } = await supabase.rpc('submit_class_for_generation', { p_group_id: c.id })
    setBusyId(null)
    if (error) { toast.error(error.message); return }
    if (!data?.ok) { toast.error(data?.message ?? 'Could not submit this class'); return }
    setDone((prev) => ({ ...prev, [c.id]: data as Done }))
    setExisting((prev) => ({ ...prev, [c.id]: { status: 'submitted', count: data.active_students } }))
    toast.success('Your school administration has been notified')
  }

  if (classes.length === 0) return null

  return (
    <div className="card p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-ink">Submit your class for result generation</h2>
        <p className="text-xs text-ink-muted mt-0.5">
          Your school administration pays for result generation. When your class results are ready, submit the class and they will be notified. You do not need to pay.
        </p>
      </div>
      {classes.map((c) => {
        const ex = existing[c.id]
        const d = done[c.id]
        return (
          <div key={c.id} className="border border-surface-200 rounded p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-medium text-ink">{c.name}</span>
                {ex && <span className="block text-xs text-ink-muted">{STATUS[ex.status] ?? ex.status}. Eligible active students: {ex.count}</span>}
              </div>
              {(!ex || ex.status === 'returned' || ex.status === 'cancelled') && (
                <button type="button" onClick={() => submit(c)} disabled={busyId === c.id} className="btn-primary btn btn-sm">
                  {busyId === c.id ? 'Submitting...' : 'Submit class for result generation'}
                </button>
              )}
            </div>
            {d && (
              <div className="mt-2 text-xs text-green-800 bg-green-50 border border-green-200 rounded p-2 space-y-0.5">
                <p className="font-medium">Your class has been submitted for result generation.</p>
                <p>Class: {d.class}</p>
                <p>Academic term: {d.term}</p>
                <p>Eligible active students: {d.active_students}</p>
                <p>Administration notification: {d.notified ? 'Sent' : 'Already sent earlier'}</p>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}