'use client'
import { useTranslations as useTx } from 'next-intl'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Loader2, ArrowLeft, CheckCircle2, Clock, XCircle } from 'lucide-react'

interface Assignment {
  id: string
  subjectName: string | null
  title: string
  issuedDate: string
  dueDate: string
  status: 'submitted' | 'late' | 'not_submitted'
}

interface Summary {
  total: number
  submitted: number
  late: number
  missed: number
}

function statusBadge(status: string, tx: (key: any) => string) {
  switch (status) {
    case 'submitted':
      return <span className="badge badge-green text-[10px] flex items-center gap-1 w-fit"><CheckCircle2 size={11} /> {tx('submitted')}</span>
    case 'late':
      return <span className="badge badge-amber text-[10px] flex items-center gap-1 w-fit"><Clock size={11} /> {tx('late')}</span>
    default:
      return <span className="badge badge-gray text-[10px] flex items-center gap-1 w-fit"><XCircle size={11} /> {tx('notSubmitted')}</span>
  }
}

export default function HomeworkView({ learnerId }: { learnerId: string }) {
  const tx = useTx('auto.componentsParentsHomeworkView')
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [featureDisabled, setFeatureDisabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/parents/homework?learnerId=${learnerId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setError(data.error)
        } else {
          setAssignments(data.assignments ?? [])
          setSummary(data.summary ?? null)
          setFeatureDisabled(!!data.featureDisabled)
        }
      })
      .catch(() => setError(tx('couldNotLoadHomework')))
      .finally(() => setLoading(false))
  }, [learnerId])

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2">
        <Loader2 size={16} className="animate-spin" /> {tx('loadingHomework')}
      </div>
    )
  }

  if (error) {
    return <div className="card p-6 text-sm text-red-600 bg-red-50 border-red-100">{error}</div>
  }

  return (
    <div className="flex flex-col gap-4">
      <Link href="/parent/dashboard" className="text-sm text-brand-500 hover:underline flex items-center gap-1 w-fit">
        <ArrowLeft size={14} /> {tx('backToDashboard')}
      </Link>

      <div>
        <h1 className="page-title">{tx('homework')}</h1>
        <p className="page-subtitle">{tx('assignmentsAndSubmissionStatusFor')}</p>
      </div>

      {featureDisabled ? (
        <div className="card p-8 text-center text-sm text-ink-muted">
          {tx('homeworkTrackingIsNotEnabled')}
        </div>
      ) : assignments.length === 0 ? (
        <div className="card p-8 text-center text-sm text-ink-muted">
          {tx('noHomeworkAssignmentsRecordedYet')}
        </div>
      ) : (
        <>
          {summary && (
            <div className="card p-4 grid grid-cols-4 gap-2 text-center">
              <div>
                <p className="text-lg font-bold text-ink">{summary.total}</p>
                <p className="text-[10px] text-ink-faint">{tx('total')}</p>
              </div>
              <div>
                <p className="text-lg font-bold text-green-600">{summary.submitted}</p>
                <p className="text-[10px] text-ink-faint">{tx('submitted')}</p>
              </div>
              <div>
                <p className="text-lg font-bold text-amber-600">{summary.late}</p>
                <p className="text-[10px] text-ink-faint">{tx('late')}</p>
              </div>
              <div>
                <p className="text-lg font-bold text-red-600">{summary.missed}</p>
                <p className="text-[10px] text-ink-faint">{tx('missed')}</p>
              </div>
            </div>
          )}

          <div className="card divide-y divide-surface-100">
            {assignments.map((a) => (
              <div key={a.id} className="px-5 py-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-ink">{a.title}</p>
                  <p className="text-xs text-ink-faint">
                    {a.subjectName ?? '—'} {tx('due')} {new Date(a.dueDate).toLocaleDateString('en-NG')}
                  </p>
                </div>
                {statusBadge(a.status, tx)}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
