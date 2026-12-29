'use client'

import { CampusSummary } from '@/components/ai-setup/CampusEditor'

type Gap = { stage: string; kind: 'missing' | 'conflict'; question: string }

export default function UniDraftPanel({ draft, gaps }: { draft: Record<string, any>; gaps: Gap[] }) {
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
        <h2 className="font-semibold text-ink">What I have so far</h2>
        {empty && skip.length === 0 && <p className="text-ink-muted text-xs">Nothing recorded yet.</p>}
        {skip.length > 0 && <p className="text-xs text-ink-muted">Skipping: {skip.join(', ')}</p>}
        <CampusSummary c={draft.campuses} />
        {fac.length > 0 && (
          <div>
            <p className="font-medium">Faculties</p>
            {fac.map((f, i) => <p key={i} className="text-xs text-ink-muted">{f.name}{f.code ? ` (${f.code})` : ''}</p>)}
          </div>
        )}
        {dep.length > 0 && (
          <div>
            <p className="font-medium">Departments</p>
            {dep.map((x, i) => <p key={i} className="text-xs text-ink-muted">{x.name}{x.faculty ? `, in ${x.faculty}` : ', faculty not stated'}</p>)}
          </div>
        )}
        {prog.length > 0 && (
          <div>
            <p className="font-medium">Programmes</p>
            {prog.map((p, i) => (
              <p key={i} className="text-xs text-ink-muted">
                {p.name}{p.department ? `, in ${p.department}` : ', department not stated'}{p.duration_years ? `, ${p.duration_years} years` : ''}
              </p>
            ))}
          </div>
        )}
        {draft.calendar && (
          <div>
            <p><span className="font-medium">Session:</span> {draft.calendar.session_name ?? 'not given'}</p>
            {terms.map((t, i) => <p key={i} className="text-xs text-ink-muted">{t.name ?? `Semester ${i + 1}`}: {t.start_date ?? '?'} to {t.end_date ?? '?'}</p>)}
          </div>
        )}
        {c && (
          <div>
            <p className="font-medium">Cohorts</p>
            <p className="text-xs text-ink-muted">Levels: {(c.levels ?? []).join(', ') || 'not stated'}</p>
            <p className="text-xs text-ink-muted">Semesters: {(c.terms ?? []).join(', ') || 'not stated'}</p>
            {c.programmes?.length > 0 && <p className="text-xs text-ink-muted">Programmes: {c.programmes.join(', ')}</p>}
          </div>
        )}
      </div>
      <div className="card p-4 flex flex-col gap-2">
        <h2 className="font-semibold text-ink">Still needed</h2>
        {gaps.length === 0 ? (
          <p className="text-xs text-green-700">Nothing is missing. You can create the plan for review.</p>
        ) : (
          gaps.map((g, i) => (
            <p key={i} className={`text-xs ${g.kind === 'conflict' ? 'text-amber-700' : 'text-ink-muted'}`}>{g.kind === 'conflict' ? 'Check: ' : ''}{g.question}</p>
          ))
        )}
      </div>
    </div>
  )
}
