// FILE: src/components/results/AttemptHistory.tsx
'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'

interface Attempt {
  registration_id: string
  attempt_number: number
  attempt_kind: string
  term_name: string
  session_name: string
  published: boolean
  grade_letter: string | null
  total_score: number | null
  outcome: string | null
}
interface CourseHistory { course_id: string | null; code: string | null; name: string | null; attempts: Attempt[] }

export default function AttemptHistory({ learnerId, showAll = false }: { learnerId: string; showAll?: boolean }) {
  const t = useTranslations('ah')
  const supabase = useMemo(() => createClient(), [])
  const [rows, setRows] = useState<CourseHistory[] | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { data, error } = await supabase.rpc('get_tertiary_attempt_history', { p_learner_id: learnerId })
      if (!cancelled) setRows(error ? [] : ((data ?? []) as CourseHistory[]))
    })()
    return () => { cancelled = true }
  }, [supabase, learnerId])

  const shown = (rows ?? []).filter(c => showAll || c.attempts.length > 1)
  if (rows === null || shown.length === 0) return null

  const kind = (k: string) => (t.has(`kind.${k}`) ? t(`kind.${k}`) : k)
  const outcome = (o: string) => (t.has(`outcome.${o}`) ? t(`outcome.${o}`) : o)
  const result = (a: Attempt) =>
    a.published
      ? `${t('grade', { grade: a.grade_letter ?? '\u2014' })}${a.total_score !== null ? ` (${Number(a.total_score).toFixed(1)})` : ''}${a.outcome ? ` \u00B7 ${outcome(a.outcome)}` : ''}`
      : t('notPub')

  return (
    <section className="rounded-2xl border border-[var(--r-line,#E2DED5)] bg-[var(--r-card,#FFFFFF)] p-4 md:p-5" aria-label={t('aria')}>
      <p className="font-medium text-[var(--r-ink,#0D1117)] mb-1">{t('title')}</p>
      <p className="text-xs text-[var(--r-muted,#5A6472)] mb-3">{t('sub')}</p>
      <ul className="space-y-3">
        {shown.map(c => (
          <li key={c.course_id ?? c.code ?? c.name ?? 'course'}>
            <p className="text-sm font-medium text-[var(--r-ink,#0D1117)]">{c.code ?? '\u2014'} {'\u00B7'} {c.name ?? ''}</p>
            <ol className="mt-1 space-y-1">
              {c.attempts.map(a => (
                <li key={a.registration_id} className="text-sm text-[var(--r-muted,#5A6472)]">
                  {t('line', { n: a.attempt_number, kind: kind(a.attempt_kind), term: a.term_name, session: a.session_name, result: result(a) })}
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
    </section>
  )
}
