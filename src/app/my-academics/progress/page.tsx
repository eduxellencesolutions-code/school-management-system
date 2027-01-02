import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill, fmtNum } from '@/components/personal/ui'
import { savePlanAction } from '../catalogue-actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

const SAMPLE = 'First Class | 4.50\nSecond Class Upper | 3.50\nSecond Class Lower | 2.40\nThird Class | 1.50\nPass | 1.00'

export default async function ProgressPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsProgressPage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.rpc('personal_plan_progress')
  const p = (data ?? {}) as Record<string, any>
  const plan = p.plan
  const text = plan ? ((plan.classification ?? []) as { label: string; min_cgpa: number }[]).map(b => `${b.label} | ${b.min_cgpa}`).join('\n') : ''
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('degreeProgress')}</h1><p className="page-subtitle">{tx('creditsCompletedCreditsRemainingAnd')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {p.applicable === false ? (
        <p className="text-sm text-ink-muted">{tx('yourProgrammeIsResearchOnly')}</p>
      ) : (
        <>
          <Section title={tx('yourProgrammeRequirements')} hint="Enter these from your handbook. The credit total and classification bands differ between institutions and programmes. The sample bands are an example only: confirm them with your institution.">
            <form action={savePlanAction} className="grid gap-3 md:grid-cols-3">
              <input type="hidden" name="back" value="/my-academics/progress" />
              <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('creditUnitsNeededToGraduate')}</label><input name="required_credits" type="number" step="0.5" min="1" defaultValue={plan?.required_credits ?? ''} className="input input-sm" /></div>
              <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('programmeLengthSemesters')}</label><input name="duration_semesters" type="number" min="1" max="40" defaultValue={plan?.duration_semesters ?? ''} className="input input-sm" /></div>
              <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('maximumCreditUnitsPerSemester')}</label><input name="max_semester_credits" type="number" step="0.5" min="1" defaultValue={plan?.max_semester_credits ?? ''} className="input input-sm" /></div>
              <div className="md:col-span-3 flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('classificationBandsOnePerLine')}</label>
                <textarea name="classification" rows={5} defaultValue={text} placeholder={SAMPLE} className="input font-mono text-xs" />
                <details className="text-xs text-ink-muted"><summary className="cursor-pointer">{tx('exampleBandsToCopyVerify')}</summary><pre className="mt-1 whitespace-pre-wrap">{SAMPLE}</pre></details></div>
              <div><button type="submit" className="btn-primary btn-sm btn">{tx('save')}</button></div>
            </form>
          </Section>

          {p.has_plan && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="card p-4"><p className="text-xs text-ink-faint">{tx('actualCgpa')}</p><p className="text-3xl font-semibold text-ink">{p.actual?.cgpa != null ? fmtNum(p.actual.cgpa) : '-'}</p>{p.actual?.current_class && <p className="text-xs text-ink-muted">{p.actual.current_class}</p>}</div>
                <div className="card p-4"><p className="text-xs text-ink-faint">{tx('creditsEarned')}</p><p className="text-2xl font-semibold text-ink">{fmtNum(p.actual?.credits_earned ?? 0, 1)} / {fmtNum(plan.required_credits, 1)}</p><p className="text-xs text-ink-muted">{p.progress?.percent_complete}{tx('complete')}</p></div>
                <div className="card p-4"><p className="text-xs text-ink-faint">{tx('creditsRemaining')}</p><p className="text-2xl font-semibold text-ink">{fmtNum(p.progress?.credits_remaining ?? 0, 1)}</p></div>
                <div className="card p-4"><p className="text-xs text-ink-faint">{tx('semestersLeftEstimate')}</p><p className="text-2xl font-semibold text-ink">{p.progress?.estimated_semesters_to_finish ?? '-'}</p><p className="text-xs text-ink-muted">{p.progress?.semesters_remaining_by_plan != null ? `${p.progress.semesters_remaining_by_plan} by programme length` : ''}</p></div>
              </div>
              <Section title={tx('whatGpaDoINeed')} hint="Projected. It assumes every remaining credit is a new attempt, and it is an estimate, not a prediction.">
                <ul className="flex flex-col gap-1 text-sm">
                  {((p.projection?.bands ?? []) as any[]).map(b => (
                    <li key={b.label} className="flex flex-wrap items-center gap-2"><strong>{b.label}</strong> <span className="text-xs text-ink-faint">CGPA {fmtNum(b.min_cgpa)} {tx('orMore')}</span>
                      {b.secured ? <Pill tone="green">{tx('secured')}</Pill> : b.needed_average_gpa == null ? <Pill tone="gray">{tx('notReached')}</Pill> : b.achievable === false ? <Pill tone="red">{tx('outOfReach')}</Pill> : <Pill tone="blue">{tx('needsAnAverageGpaOf')} {fmtNum(b.needed_average_gpa)} {tx('fromHere')}</Pill>}</li>
                  ))}
                  {((p.projection?.bands ?? []) as any[]).length === 0 && <li className="text-ink-faint">{tx('addClassificationBandsAboveTo')}</li>}
                </ul>
              </Section>
            </>
          )}
          {!p.has_plan && <p className="text-sm text-ink-muted">{tx('saveYourCreditRequirementAbove')} {p.actual?.cgpa != null ? fmtNum(p.actual.cgpa) : 'not available yet'}.</p>}
        </>
      )}
    </div>
  )
}