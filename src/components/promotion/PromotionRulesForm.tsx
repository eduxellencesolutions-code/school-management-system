'use client'

import { useState, useEffect } from 'react'
import { Loader2, CheckCircle2, Info } from 'lucide-react'
import { useTranslations as useTx } from 'next-intl'

interface Rules {
  min_average: number
  max_failed_subjects: number
  min_attendance: number
  auto_promote_all: boolean
  fail_threshold?: number
}

export default function PromotionRulesForm() {
  const tx = useTx('auto.componentsPromotionPromotionRulesForm')
  const [rules, setRules] = useState<Rules | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    fetch('/api/promotion/rules')
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setError(data.error)
        } else {
          setRules(data.rules)
        }
      })
      .catch(() => setError(tx('couldNotLoadPromotionRules')))
      .finally(() => setLoading(false))
  }, [])

  async function save() {
    if (!rules) return
    setSaving(true)
    setError(null)
    setSaved(false)

    const res = await fetch('/api/promotion/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        minAverage: rules.min_average,
        maxFailedSubjects: rules.max_failed_subjects,
        minAttendance: rules.min_attendance,
        autoPromoteAll: rules.auto_promote_all,
        failThreshold: rules.fail_threshold ?? 40,
      }),
    })

    const data = await res.json()
    if (data.success) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } else {
      setError(data.error ?? tx('failedToSavePromotionRules'))
    }
    setSaving(false)
  }

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2">
        <Loader2 size={16} className="animate-spin" /> {tx('loading')}
      </div>
    )
  }

  if (error && !rules) {
    return <div className="card p-6 text-sm text-red-600 bg-red-50 border-red-100">{error}</div>
  }

  if (!rules) return null

  return (
    <div className="card p-6 max-w-lg flex flex-col gap-5">
      <div className="flex items-start gap-2 p-3 rounded bg-brand-50 border border-brand-100">
        <Info size={15} className="text-brand-600 mt-0.5 shrink-0" />
        <p className="text-xs text-brand-700 leading-relaxed">
          {tx('theseRulesAreUsedTo')} <strong>{tx('recommendations')}</strong> {tx('inThePromotionCenterAdmins')}
        </p>
      </div>

      <label className="flex items-center gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={rules.auto_promote_all}
          onChange={(e) => setRules({ ...rules, auto_promote_all: e.target.checked })}
          className="w-4 h-4"
        />
        <div>
          <p className="text-sm font-medium text-ink">{tx('promoteAllStudentsAutomatically')}</p>
          <p className="text-xs text-ink-faint">{tx('skipTheCriteriaBelowAnd')}</p>
        </div>
      </label>

      <div className={rules.auto_promote_all ? 'opacity-40 pointer-events-none' : ''}>
        <div className="flex flex-col gap-4">
          <div>
            <label className="block text-sm font-medium text-ink mb-1">{tx('minimumAverage')}</label>
            <input
              type="number"
              min={0}
              max={100}
              value={rules.min_average}
              onChange={(e) => setRules({ ...rules, min_average: Number(e.target.value) })}
              className="w-full border border-surface-200 rounded px-3 py-2 text-sm"
            />
            <p className="text-xs text-ink-faint mt-1">{tx('studentsBelowThisAverageAre')}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">{tx('maximumFailedSubjects')}</label>
            <input
              type="number"
              min={0}
              value={rules.max_failed_subjects}
              onChange={(e) => setRules({ ...rules, max_failed_subjects: Number(e.target.value) })}
              className="w-full border border-surface-200 rounded px-3 py-2 text-sm"
            />
            <p className="text-xs text-ink-faint mt-1">{tx('studentsFailingMoreSubjectsThan')}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">{tx('subjectFailMark')}</label>
            <input
              type="number"
              min={0}
              max={100}
              value={rules.fail_threshold ?? 40}
              onChange={(e) => setRules({ ...rules, fail_threshold: Number(e.target.value) })}
              className="w-full border border-surface-200 rounded px-3 py-2 text-sm"
            />
            <p className="text-xs text-ink-faint mt-1">{tx('aSubjectScoringBelowThis')}</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">{tx('minimumAttendance')}</label>
            <input
              type="number"
              min={0}
              max={100}
              value={rules.min_attendance}
              onChange={(e) => setRules({ ...rules, min_attendance: Number(e.target.value) })}
              className="w-full border border-surface-200 rounded px-3 py-2 text-sm"
            />
            <p className="text-xs text-ink-faint mt-1">{tx('studentsBelowThisAttendanceRate')}</p>
          </div>
        </div>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="flex items-center gap-3">
        <button onClick={save} disabled={saving} className="btn-primary btn">
          {saving ? tx('saving') : tx('saveRules')}
        </button>
        {saved && (
          <span className="flex items-center gap-1 text-xs text-green-600">
            <CheckCircle2 size={14} /> {tx('saved')}
          </span>
        )}
      </div>
    </div>
  )
}