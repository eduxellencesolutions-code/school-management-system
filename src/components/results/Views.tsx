'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import type { BundleCourse, ResultsBundle } from '@/lib/results/bundleTypes'
import { useCountUp } from './useCountUp'

export const fmt = (n: number | null | undefined, d = 2): string =>
  n === null || n === undefined ? '\u2014' : Number(n).toFixed(d)

const SERIF = { fontFamily: 'Georgia, "Times New Roman", serif' } as const
export const CARD = 'rounded-2xl border border-[var(--r-line)] bg-[var(--r-card)] p-4 md:p-5'

type T = (k: string, v?: Record<string, any>) => string

function outcomeText(c: BundleCourse, t: any): string {
  if (c.outcome) return t.has(`outcome.${c.outcome}`) ? t(`outcome.${c.outcome}`) : c.outcome
  return t('notConfigured')
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={CARD}>
      <p className="text-xs uppercase tracking-wider text-[var(--r-muted)]">{label}</p>
      <p className="text-3xl font-semibold mt-1 text-[var(--r-ink)]" style={SERIF}>{value}</p>
      {hint && <p className="text-xs text-[var(--r-muted)] mt-1">{hint}</p>}
    </div>
  )
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className={CARD}>
      <p className="font-medium text-[var(--r-ink)]">{title}</p>
      <p className="text-sm text-[var(--r-muted)] mt-1">{body}</p>
    </div>
  )
}

function distribution(courses: BundleCourse[]): { letter: string; count: number }[] {
  const m = new Map<string, number>()
  courses.forEach(c => { if (c.grade_letter) m.set(c.grade_letter, (m.get(c.grade_letter) ?? 0) + 1) })
  return Array.from(m.entries()).map(([letter, count]) => ({ letter, count })).sort((a, b) => a.letter.localeCompare(b.letter))
}

export function SemesterView({ bundle, termId, onTermChange }: { bundle: ResultsBundle; termId: string | null; onTermChange: (id: string) => void }) {
  const t = useTranslations('rv')
  const sems = bundle.semesters
  const sem = sems.find(s => s.term_id === termId) ?? sems[sems.length - 1] ?? null
  const dist = useMemo(() => distribution(sem ? sem.courses : []), [sem])
  if (!sem) return <Empty title={t('noSemT')} body={t('noSemB')} />

  const prev = [...sems].filter(s => s.ordinal < sem.ordinal && s.gpa !== null).pop() ?? null
  const delta = sem.gpa !== null && prev !== null && prev.gpa !== null ? sem.gpa - prev.gpa : null
  const maxCount = Math.max(1, ...dist.map(d => d.count))
  const scaleMax = sem.scale?.max_point ?? null
  const stateLabel = t.has(`state.${sem.state}`) ? t(`state.${sem.state}`) : sem.state

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <label htmlFor="edux-sem" className="text-xs uppercase tracking-wider text-[var(--r-muted)]">{t('semester')}</label>
          <select id="edux-sem" className="block mt-1 rounded-lg border border-[var(--r-line)] bg-[var(--r-card)] text-[var(--r-ink)] px-3 py-2 text-sm"
            value={sem.term_id} onChange={e => onTermChange(e.target.value)}>
            {sems.map(s => <option key={s.term_id} value={s.term_id}>{s.term_name} {'\u00B7'} {s.session_name}</option>)}
          </select>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-full border border-[var(--r-line)] text-[var(--r-muted)]">{stateLabel}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Stat label={t('semGpa')} value={fmt(sem.gpa)} hint={scaleMax ? t('outOf', { max: scaleMax.toFixed(1) }) : undefined} />
        <Stat label={t('cgpa')} value={fmt(sem.cgpa_to_date)} hint={t('upTo')} />
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className={CARD}><p className="text-xs text-[var(--r-muted)]">{t('attempted')}</p><p className="text-xl font-semibold text-[var(--r-ink)]" style={SERIF}>{fmt(sem.credits_attempted, 0)}</p></div>
        <div className={CARD}><p className="text-xs text-[var(--r-muted)]">{t('earned')}</p><p className="text-xl font-semibold text-[var(--r-ink)]" style={SERIF}>{fmt(sem.credits_earned, 0)}</p></div>
        <div className={CARD}><p className="text-xs text-[var(--r-muted)]">{t('counted')}</p><p className="text-xl font-semibold text-[var(--r-ink)]" style={SERIF}>{fmt(sem.credits_counted_toward_cgpa, 0)}</p></div>
      </div>

      {sem.pending_courses > 0 && (
        <div className={CARD}>
          <p className="font-medium text-[var(--r-ink)]">{t('pendingN', { count: sem.pending_courses })}</p>
          <ul className="mt-1 text-sm text-[var(--r-muted)] list-disc pl-5">
            {sem.pending.map((p, i) => <li key={i}>{p.code ?? '\u2014'} {'\u00B7'} {p.name}</li>)}
          </ul>
        </div>
      )}

      <div className={CARD}>
        <p className="font-medium text-[var(--r-ink)] mb-2">{t('courses')}</p>
        {sem.courses.length === 0 && <p className="text-sm text-[var(--r-muted)]">{t('noPub')}</p>}
        {sem.courses.map(c => (
          <details key={c.subject_id} className="border-t border-[var(--r-line)] py-2">
            <summary className="flex items-center justify-between gap-3 cursor-pointer list-none">
              <span className="min-w-0 text-sm">
                <span className="font-medium text-[var(--r-ink)]">{c.code ?? '\u2014'}</span>
                <span className="text-[var(--r-muted)]"> {'\u00B7'} {c.name}</span>
              </span>
              <span className="shrink-0 text-sm text-[var(--r-ink)]">
                <b>{c.grade_letter ?? '\u2014'}</b> <span className="text-[var(--r-muted)]">({fmt(c.grade_point, 1)})</span>
              </span>
            </summary>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm mt-2">
              {((c as unknown as { components?: { name: string; max: number; score: number | null }[] }).components ?? []).map(cp => (
                <div key={cp.name} className="contents"><dt className="text-[var(--r-muted)]">{cp.name} <span className="text-xs">(/{fmt(cp.max, 0)})</span></dt><dd className="text-[var(--r-ink)]">{fmt(cp.score, 1)}</dd></div>
              ))}
              <dt className="text-[var(--r-muted)]">{t('score')}</dt><dd className="text-[var(--r-ink)]">{fmt(c.total_score, 1)}</dd>
              <dt className="text-[var(--r-muted)]">{t('creditUnits')}</dt><dd className="text-[var(--r-ink)]">{fmt(c.credit_unit, 0)}</dd>
              <dt className="text-[var(--r-muted)]">{t('qp')}</dt><dd className="text-[var(--r-ink)]">{fmt(c.quality_points, 1)}</dd>
              <dt className="text-[var(--r-muted)]">{t('outcomeL')}</dt><dd className="text-[var(--r-ink)]">{outcomeText(c, t)}</dd>
              <dt className="text-[var(--r-muted)]">{t('earned')}</dt><dd className="text-[var(--r-ink)]">{fmt(c.credits_earned, 0)}</dd>
              {c.is_repeat && (<><dt className="text-[var(--r-muted)]">{t('attemptL')}</dt><dd className="text-[var(--r-ink)]">{t('attemptOf', { n: c.attempt_number })}</dd></>)}
            </dl>
          </details>
        ))}
      </div>

      {dist.length > 0 && (
        <div className={CARD}>
          <p className="font-medium text-[var(--r-ink)] mb-2">{t('dist')}</p>
          <ul className="space-y-1.5">
            {dist.map(d => (
              <li key={d.letter} className="flex items-center gap-3 text-sm">
                <span className="w-6 font-semibold text-[var(--r-ink)]">{d.letter}</span>
                <span className="flex-1 h-2 rounded bg-[var(--r-line)]">
                  <span className="block h-2 rounded bg-[var(--r-accent)]" style={{ width: `${(d.count / maxCount) * 100}%` }} />
                </span>
                <span className="w-24 text-right text-[var(--r-muted)]">{t('courseN', { count: d.count })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {delta !== null && prev !== null && (
        <div className={CARD}>
          <p className="font-medium text-[var(--r-ink)]">{t('compared', { name: prev.term_name })}</p>
          <p className="text-sm text-[var(--r-muted)] mt-1">
            {Math.abs(delta) < 0.005
              ? t('unchanged', { gpa: fmt(sem.gpa) })
              : delta > 0
                ? t('rose', { d: delta.toFixed(2), from: fmt(prev.gpa), to: fmt(sem.gpa) })
                : t('lower', { d: Math.abs(delta).toFixed(2), from: fmt(prev.gpa), to: fmt(sem.gpa), cgpa: fmt(sem.cgpa_to_date) })}
          </p>
        </div>
      )}

      <div className={CARD}>
        <p className="font-medium text-[var(--r-ink)]">{t('how')}</p>
        <p className="text-sm text-[var(--r-muted)] mt-1">{t('howBody')}</p>
        <p className="font-mono text-sm text-[var(--r-ink)] mt-2">{fmt(sem.quality_points, 1)} {'\u00F7'} {fmt(sem.credits_counted_toward_cgpa, 0)} = {fmt(sem.gpa)}</p>
        <p className="text-xs text-[var(--r-muted)] mt-2">{bundle.rules.gpa_rule}</p>
      </div>
    </div>
  )
}

export function YearView({ bundle, sessionId, onSessionChange }: { bundle: ResultsBundle; sessionId: string | null; onSessionChange: (id: string) => void }) {
  const t = useTranslations('rv')
  const years = bundle.years.filter(y => y.published_courses > 0)
  const year = years.find(y => y.session_id === sessionId) ?? years[years.length - 1] ?? null
  if (!year) return <Empty title={t('yearNoneT')} body={t('yearNoneB')} />

  const tot = bundle.totals
  const chartMax = tot.cgpa_scale_max ?? Math.max(1, ...year.semesters.map(s => s.gpa ?? 0))
  const pct = tot.credits_required ? Math.min(100, Math.round((tot.credits_earned / tot.credits_required) * 100)) : null
  const barW = 56
  const gap = 24
  const width = Math.max(240, year.semesters.length * (barW + gap) + gap)

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="edux-year" className="text-xs uppercase tracking-wider text-[var(--r-muted)]">{t('year')}</label>
        <select id="edux-year" className="block mt-1 rounded-lg border border-[var(--r-line)] bg-[var(--r-card)] text-[var(--r-ink)] px-3 py-2 text-sm"
          value={year.session_id} onChange={e => onSessionChange(e.target.value)}>
          {years.map(y => <option key={y.session_id} value={y.session_id}>{y.session_name}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Stat label={t('yearGpa')} value={fmt(year.gpa)} hint={t('yearGpaHint')} />
        <Stat label={t('cgpa')} value={fmt(year.cgpa_at_end)} hint={t('cgpaEnd')} />
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className={CARD}><p className="text-xs text-[var(--r-muted)]">{t('attempted')}</p><p className="text-xl font-semibold text-[var(--r-ink)]" style={SERIF}>{fmt(year.credits_attempted, 0)}</p></div>
        <div className={CARD}><p className="text-xs text-[var(--r-muted)]">{t('earned')}</p><p className="text-xl font-semibold text-[var(--r-ink)]" style={SERIF}>{fmt(year.credits_earned, 0)}</p></div>
        <div className={CARD}><p className="text-xs text-[var(--r-muted)]">{t('courses')}</p><p className="text-xl font-semibold text-[var(--r-ink)]" style={SERIF}>{year.published_courses}</p></div>
      </div>

      <div className={CARD}>
        <p className="font-medium text-[var(--r-ink)] mb-2">{t('semGpaYear')}</p>
        <svg viewBox={`0 0 ${width} 140`} className="w-full max-w-md" role="img" aria-label={t('chartAria')}>
          {year.semesters.map((s, i) => {
            const h = s.gpa !== null ? (s.gpa / chartMax) * 90 : 0
            const x = gap + i * (barW + gap)
            return (
              <g key={s.term_id}>
                <rect x={x} y={100 - h} width={barW} height={h} rx={6} fill="var(--r-accent)" />
                <text x={x + barW / 2} y={94 - h} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--r-ink)">{s.gpa !== null ? s.gpa.toFixed(2) : '\u2014'}</text>
                <text x={x + barW / 2} y={120} textAnchor="middle" fontSize="10" fill="var(--r-muted)">{s.term_name.length > 11 ? s.term_name.slice(0, 10) + '\u2026' : s.term_name}</text>
              </g>
            )
          })}
        </svg>
        <table className="w-full text-sm mt-2">
          <thead><tr className="text-left text-xs text-[var(--r-muted)]"><th className="py-1">{t('semester')}</th><th>{t('gpaCol')}</th><th>{t('creditsCol')}</th></tr></thead>
          <tbody>
            {year.semesters.map(s => (
              <tr key={s.term_id} className="border-t border-[var(--r-line)] text-[var(--r-ink)]">
                <td className="py-1">{s.term_name}</td><td>{fmt(s.gpa)}</td><td>{fmt(s.credits_attempted, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={CARD}>
        <p className="font-medium text-[var(--r-ink)]">{t('progTitle')}</p>
        {tot.credits_required ? (
          <>
            <div className="h-2 rounded bg-[var(--r-line)] mt-2" role="progressbar" aria-valuemin={0} aria-valuemax={tot.credits_required} aria-valuenow={tot.credits_earned} aria-label={t('progBar')}>
              <div className="h-2 rounded bg-[var(--r-accent)]" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-sm text-[var(--r-muted)] mt-2">{t('progLine', { earned: fmt(tot.credits_earned, 0), total: tot.credits_required, left: fmt(tot.credits_remaining, 0) })}</p>
          </>
        ) : (
          <p className="text-sm text-[var(--r-muted)] mt-1">{t('noReq')}</p>
        )}
      </div>
    </div>
  )
}

export function FinalView({ bundle }: { bundle: ResultsBundle }) {
  const t = useTranslations('rv')
  const approved = bundle.final_state === 'graduation_approved' && bundle.graduation !== null
  const tot = bundle.totals
  const revealTarget = approved ? (bundle.graduation?.final_cgpa ?? tot.cgpa) : null
  const revealCgpa = useCountUp(revealTarget)
  const lastSem = [...bundle.semesters].reverse().find(s => s.gpa !== null) ?? null
  const p = bundle.profile

  if (!approved) {
    const pct = tot.credits_required ? Math.min(100, Math.round((tot.credits_earned / tot.credits_required) * 100)) : null
    return (
      <div className="space-y-4">
        <div className={CARD}>
          <p className="font-medium text-[var(--r-ink)]">{t('soFarT')}</p>
          <p className="text-sm text-[var(--r-muted)] mt-1">{t('soFarB')}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Stat label={t('cgpa')} value={fmt(tot.cgpa)} hint={tot.cgpa_scale_max ? t('outOf', { max: tot.cgpa_scale_max.toFixed(1) }) : undefined} />
          <Stat label={t('earned')} value={fmt(tot.credits_earned, 0)} hint={tot.credits_required ? t('ofReq', { total: tot.credits_required }) : t('reqNot')} />
          <Stat label={t('semsDone')} value={String(tot.semesters_completed)} hint={t('withPub', { count: tot.semesters_with_results })} />
          <Stat label={t('lastGpa')} value={fmt(lastSem?.gpa)} hint={lastSem ? lastSem.term_name : undefined} />
        </div>
        {pct !== null && (
          <div className={CARD}>
            <div className="h-2 rounded bg-[var(--r-line)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t('progAria')}>
              <div className="h-2 rounded bg-[var(--r-accent)]" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-sm text-[var(--r-muted)] mt-2">{t('pctEarned', { pct })}</p>
          </div>
        )}
      </div>
    )
  }

  const g = bundle.graduation
  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-6 md:p-8 text-center border-2" style={{ borderColor: 'var(--r-gold)', background: 'var(--r-card)' }}>
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--r-muted)]">{t('approved')}</p>
        <p className="mt-3 text-sm text-[var(--r-muted)]">{t('finalCgpa')}</p>
        <p className="text-6xl font-semibold text-[var(--r-ink)]" style={SERIF}>{revealCgpa}</p>
        {g?.classification && <p className="mt-3 text-lg text-[var(--r-ink)]" style={SERIF}>{g.classification}</p>}
        <p className="mt-2 text-xs text-[var(--r-muted)]">
          {g?.graduation_session ? t('recordedFor', { name: bundle.institution.name, session: g.graduation_session }) : t('recorded', { name: bundle.institution.name })}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Stat label={t('earned')} value={fmt(tot.credits_earned, 0)} />
        <Stat label={t('semsDone')} value={String(tot.semesters_completed)} />
        <Stat label={t('lastGpa')} value={fmt(lastSem?.gpa)} hint={t('lastHint')} />
        <Stat label={t('courses')} value={String(tot.courses_published)} />
      </div>
      <div className={CARD}>
        <p className="text-sm text-[var(--r-ink)]">{p.programme_name}{p.degree_type ? ` (${p.degree_type})` : ''}</p>
        <p className="text-sm text-[var(--r-muted)]">{p.department_name} {'\u00B7'} {p.faculty_name}</p>
      </div>
    </div>
  )
}