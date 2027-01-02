'use client'

import { CampusSummary } from '@/components/ai-setup/CampusEditor'
import { useTranslations as useTx } from 'next-intl'

type Gap = { stage: string; kind: 'missing' | 'conflict'; question: string }

export default function UniDraftPanel({ draft, gaps }: { draft: Record<string, any>; gaps: Gap[] }) {
  const tx = useTx('auto.dashboardSettingsAiSetupUniDraftPanel')
  const fac: any[] = draft.faculties ?? []
  const dep: any[] = draft.departments ?? []
  const prog: any[] = draft.programmes ?? []
  const terms: any[] = draft.calendar?.terms ?? []
  const c = draft.cohorts
  const skip: string[] = draft.skip ?? []
  const empty = !fac.length && !dep.length && !prog.length && !draft.calendar && !c && !draft.campuses?.mode
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{tx('whatIHaveSoFar')}</h2>
        {empty && skip.length === 0 && <p className="text-ink-muted text-xs">{tx('nothingRecordedYet')}</p>}
        {skip.length > 0 && <p className="text-xs text-ink-muted">{tx('skipping')} {skip.join(', ')}</p>}
        <CampusSummary c={draft.campuses} />
        {fac.length > 0 && (
          <div>
            <p className="font-medium">{tx('faculties')}</p>
            {fac.map((f, i) => <p key={i} className="text-xs text-ink-muted">{f.name}{f.code ? ` (${f.code})` : ''}</p>)}
          </div>
        )}
        {dep.length > 0 && (
          <div>
            <p className="font-medium">{tx('departments')}</p>
            {dep.map((x, i) => <p key={i} className="text-xs text-ink-muted">{x.name}{x.faculty ? `, in ${x.faculty}` : ', faculty not stated'}</p>)}
          </div>
        )}
        {prog.length > 0 && (
          <div>
            <p className="font-medium">{tx('programmes')}</p>
            {prog.map((p, i) => (
              <p key={i} className="text-xs text-ink-muted">
                {p.name}{p.department ? `, in ${p.department}` : ', department not stated'}{p.duration_years ? `, ${p.duration_years} years` : ''}
              </p>
            ))}
          </div>
        )}
        {draft.calendar && (
          <div>
            <p><span className="font-medium">{tx('session')}</span> {draft.calendar.session_name ?? 'not given'}</p>
            {terms.map((t, i) => <p key={i} className="text-xs text-ink-muted">{t.name ?? `Semester ${i + 1}`}: {t.start_date ?? '?'} {tx('to')} {t.end_date ?? '?'}</p>)}
          </div>
        )}
        {c && (
          <div>
            <p className="font-medium">{tx('cohorts')}</p>
            <p className="text-xs text-ink-muted">{tx('levels')} {(c.levels ?? []).join(', ') || 'not stated'}</p>
            <p className="text-xs text-ink-muted">{tx('semesters')} {(c.terms ?? []).join(', ') || 'not stated'}</p>
            {c.programmes?.length > 0 && <p className="text-xs text-ink-muted">{tx('programmes2')} {c.programmes.join(', ')}</p>}
          </div>
        )}
      </div>
      <div className="card p-4 flex flex-col gap-2">
        <h2 className="font-semibold text-ink">{tx('stillNeeded')}</h2>
        {gaps.length === 0 ? (
          <p className="text-xs text-green-700">{tx('nothingIsMissingYouCan')}</p>
        ) : (
          gaps.map((g, i) => (
            <p key={i} className={`text-xs ${g.kind === 'conflict' ? 'text-amber-700' : 'text-ink-muted'}`}>{g.kind === 'conflict' ? tx('check') : ''}{g.question}</p>
          ))
        )}
      </div>
    </div>
  )
}
