'use client'

import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

type Cls = { id: string; name: string }
type Done = { class: string; term: string; active_students: number; notified: boolean }
type Existing = { status: string; count: number }

const buildSTATUS = (tx: (key: any) => string): Record<string, string> => ({
  submitted: tx('submittedWaitingForSchoolAdministration'),
  returned: tx('returnedForCorrection'),
  paid: tx('paymentConfirmed'),
  generated: tx('resultsGenerated'),
  cancelled: tx('cancelled'),
})

export default function SubmitClassPanel({ classes }: { classes: Cls[] }) {
  const tx = useTx('auto.componentsReportsSubmitClassPanel')
  const STATUS = buildSTATUS(tx)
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
    if (!data?.ok) { toast.error(data?.message ?? tx('couldNotSubmitThisClass')); return }
    setDone((prev) => ({ ...prev, [c.id]: data as Done }))
    setExisting((prev) => ({ ...prev, [c.id]: { status: 'submitted', count: data.active_students } }))
    toast.success(tx('yourSchoolAdministrationHasBeen'))
  }

  if (classes.length === 0) return null

  return (
    <div className="card p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-ink">{tx('submitYourClassForResult')}</h2>
        <p className="text-xs text-ink-muted mt-0.5">
          {tx('yourSchoolAdministrationPaysFor')}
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
                {ex && <span className="block text-xs text-ink-muted">{STATUS[ex.status] ?? ex.status}{tx('eligibleActiveStudents')} {ex.count}</span>}
              </div>
              {(!ex || ex.status === 'returned' || ex.status === 'cancelled') && (
                <button type="button" onClick={() => submit(c)} disabled={busyId === c.id} className="btn-primary btn btn-sm">
                  {busyId === c.id ? tx('submitting') : tx('submitClassForResultGeneration')}
                </button>
              )}
            </div>
            {d && (
              <div className="mt-2 text-xs text-green-800 bg-green-50 border border-green-200 rounded p-2 space-y-0.5">
                <p className="font-medium">{tx('yourClassHasBeenSubmitted')}</p>
                <p>{tx('class')} {d.class}</p>
                <p>{tx('academicTerm')} {d.term}</p>
                <p>{tx('eligibleActiveStudents2')} {d.active_students}</p>
                <p>{tx('administrationNotification')} {d.notified ? tx('sent') : tx('alreadySentEarlier')}</p>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}