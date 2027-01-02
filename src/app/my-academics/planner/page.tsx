import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Section, fmtNum } from '@/components/personal/ui'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function PlannerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsPlannerPage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const target = pickParam(sp, 'target')
  const credits = pickParam(sp, 'credits')
  const rows = Array.from({ length: 6 }).map((_, i) => ({ code: pickParam(sp, `code${i}`), credit: pickParam(sp, `credit${i}`), points: pickParam(sp, `points${i}`) }))
  const filled = rows.filter(r => r.code.trim() && r.credit && r.points)
  let targetRes: any = null
  let whatIf: any = null
  let error = ''
  if (target && credits) {
    const { data, error: e } = await c.rpc('personal_student_target_gpa', { p_target: Number(target), p_credits: Number(credits), p_max: null })
    if (e) error = e.message; else targetRes = data
  }
  if (filled.length > 0) {
    const { data, error: e } = await c.rpc('personal_student_whatif', { p_courses: filled.map(r => ({ code: r.code, credit: r.credit, points: r.points })) })
    if (e) error = e.message; else whatIf = data
  }
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('whatIfPlanner')}</h1><p className="page-subtitle">{tx('tryHypotheticalResultsWithoutChanging')}</p></div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Section title={tx('whatGpaDoINeed')} hint="Uses your recorded courses and your repeat rule.">
        <form method="get" className="flex flex-wrap gap-2 items-end">
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('cgpaIWant')}</label><input name="target" type="number" step="0.01" min="0" defaultValue={target} className="input input-sm w-28" /></div>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('creditUnitsNextSemester')}</label><input name="credits" type="number" step="0.5" min="0.5" defaultValue={credits} className="input input-sm w-36" /></div>
          <button type="submit" className="btn-primary btn-sm btn">{tx('calculate')}</button>
        </form>
        {targetRes && (targetRes.achievable
          ? <p className="text-sm text-ink">{tx('toReachACgpaOf')} <strong>{target}</strong> {tx('with')} {credits} {tx('moreCreditUnitsYouWould')} <strong>{fmtNum(targetRes.needed_gpa)}</strong>. <span className="text-xs text-ink-faint">{tx('hypothetical')}</span></p>
          : <p className="text-sm text-amber-800">{tx('thatCgpaIsOutOf')} {credits} {tx('creditUnitsIs')} <strong>{fmtNum(targetRes.max_possible_cgpa)}</strong>. <span className="text-xs">{tx('hypothetical')}</span></p>)}
      </Section>
      <Section title={tx('testHypotheticalGrades')} hint="Type grade points (not letters) and credit units for courses you might take.">
        <form method="get" className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-3 gap-2">
              <input name={`code${i}`} defaultValue={r.code} placeholder={tx('courseCode')} className="input input-sm" />
              <input name={`credit${i}`} type="number" step="0.5" defaultValue={r.credit} placeholder={tx('creditUnits')} className="input input-sm" />
              <input name={`points${i}`} type="number" step="0.01" defaultValue={r.points} placeholder={tx('gradePoints')} className="input input-sm" />
            </div>
          ))}
          <div><button type="submit" className="btn-secondary btn-sm btn">{tx('testTheseGrades')}</button></div>
        </form>
        {whatIf && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
            <div className="border border-surface-200 rounded p-2"><p className="text-[10px] text-ink-faint">{tx('actualCgpaNow')}</p><p className="font-semibold">{whatIf.current_cgpa != null ? fmtNum(whatIf.current_cgpa) : '-'}</p></div>
            <div className="border border-surface-200 rounded p-2"><p className="text-[10px] text-ink-faint">{tx('hypotheticalSemesterGpa')}</p><p className="font-semibold">{whatIf.hypothetical_gpa != null ? fmtNum(whatIf.hypothetical_gpa) : '-'}</p></div>
            <div className="border border-surface-200 rounded p-2"><p className="text-[10px] text-ink-faint">{tx('hypotheticalCgpaAfter')}</p><p className="font-semibold">{whatIf.projected_cgpa != null ? fmtNum(whatIf.projected_cgpa) : '-'}</p></div>
            <div className="border border-surface-200 rounded p-2"><p className="text-[10px] text-ink-faint">{tx('creditsCountedAfter')}</p><p className="font-semibold">{whatIf.projected_credits != null ? fmtNum(whatIf.projected_credits, 1) : '-'}</p></div>
          </div>
        )}
      </Section>
    </div>
  )
}