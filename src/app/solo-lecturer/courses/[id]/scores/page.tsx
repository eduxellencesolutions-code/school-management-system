import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill, fmtNum } from '@/components/personal/ui'
import SheetFill from '@/components/personal/SheetFill'
import TemplateLink from '@/components/personal/TemplateLink'
import { importScoresAction, finaliseCourseAction, reopenCourseAction } from '../../../actions'
import ScoreGrid from '@/components/personal/ScoreGrid'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function ScoresPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.soloLecturerCoursesIdScoresPage')
  const { id } = await params
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data: gb, error } = await c.rpc('personal_course_gradebook', { p_course_id: id })
  if (error || !gb) notFound()
  const g = gb as any
  const course = g.course
  const locked = course.status === 'finalised'
  const comps = g.components as any[]
  const students = g.students as any[]
  const B = `/solo-lecturer/courses/${id}/scores`
  const { data: events } = await c.from('personal_course_events').select('event, reason, created_at').eq('course_id', id).order('created_at', { ascending: false })

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <Link href={`/solo-lecturer/courses/${id}`} className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {course.code}</Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className="page-title">{course.code}{tx('scoresAndResults')}</h1><p className="page-subtitle">{course.term} &middot; {g.scale?.name ?? tx('noGradingScale')}</p></div>
        <Pill tone={locked ? 'green' : 'blue'}>{course.status}{locked ? ` (version ${course.finalisation_no})` : ''}</Pill>
      </div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      {comps.length === 0 || students.length === 0 ? (
        <p className="text-sm text-ink-muted">{tx('setUpAssessmentComponentsAnd')} <Link href={`/solo-lecturer/courses/${id}`} className="text-brand-600 hover:underline">{tx('coursePage')}</Link> {tx('first')}</p>
      ) : (
        <Section title={locked ? 'Final results' : 'Score entry'} hint={locked ? 'These results are fixed. Reopen the course, with a reason, to change them.' : 'Type scores into the grid. Each score saves automatically a moment after you stop typing. Totals and grades are a preview until you finalise. Leave a box empty for no score yet.'}>
          {locked ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100">
                  <th className="py-2 pr-3">{tx('matric')}</th><th className="pr-3">{tx('name')}</th>
                  {comps.map(cp => <th key={cp.id} className="pr-3">{cp.name}</th>)}
                  <th className="pr-3">{tx('total')}</th><th className="pr-3">{tx('grade')}</th><th>{tx('points')}</th>
                </tr></thead>
                <tbody>
                  {students.map(s => {
                    const fin = s.final
                    return (
                      <tr key={s.enrollment_id} className="border-b border-surface-50">
                        <td className="py-1.5 pr-3 whitespace-nowrap">{s.matric_no}</td><td className="pr-3 whitespace-nowrap">{s.name}</td>
                        {comps.map(cp => <td key={cp.id} className="pr-3">{s.scores?.[cp.id] ?? '-'}</td>)}
                        <td className="pr-3">{fin?.total != null ? fmtNum(fin.total) : '-'}{fin && !fin.complete ? <span className="text-[10px] text-amber-700"> {tx('incomplete')}</span> : null}</td>
                        <td className="pr-3 font-medium">{fin?.grade_letter ?? '-'}</td><td>{fin?.grade_points != null ? fmtNum(fin.grade_points) : '-'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <ScoreGrid courseId={id} comps={comps} students={students} />
          )}
        </Section>
      )}

      {!locked && comps.length > 0 && students.length > 0 && (
        <>
          <Section title={tx('importScoresFromASpreadsheet')} hint="An Excel (.xlsx) or CSV file with a matric number column and one column per component, named exactly as the components. Existing scores for the same cells are replaced.">
            <form action={importScoresAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} />
              <TemplateLink fileName={`${course.code}_scores_template.csv`} headers={['matric', 'name', ...comps.map(x => x.name)]} rows={students.map(s => [String(s.matric_no ?? ''), String(s.name ?? '')])} />
              <SheetFill />
              <textarea name="text" rows={3} placeholder={`matric,${comps.map(x => x.name).join(',')}`} className="input font-mono text-xs" />
              <div><button type="submit" className="btn-secondary btn-sm btn">{tx('importScores')}</button></div>
            </form>
          </Section>
          <Section title={tx('finaliseThisCourse')} hint="Finalising fixes the results and locks the grading scale. Weights must add up to 100. Report generation is separate and is the step that needs payment.">
            <form action={finaliseCourseAction} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allow_incomplete" /> {tx('allowStudentsWithMissingScores')}</label>
              <button type="submit" className="btn-primary btn-sm btn">{tx('finaliseCourse')}</button>
            </form>
          </Section>
        </>
      )}

      {locked && (
        <Section title={tx('reopenThisCourse')} hint="Reopening clears the results so you can correct scores, then finalise again. Your reason is recorded permanently.">
          <form action={reopenCourseAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} />
            <input name="reason" required placeholder={tx('reasonForReopening')} className="input input-sm flex-1 min-w-[16rem]" />
            <button type="submit" className="btn-secondary btn-sm btn">{tx('reopen')}</button>
          </form>
        </Section>
      )}

      {((events ?? []) as any[]).length > 0 && (
        <Section title={tx('history')}>
          <ul className="text-xs text-ink-muted flex flex-col gap-1">
            {((events ?? []) as any[]).map((e, i) => <li key={i}>{new Date(e.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}: {e.event}{e.reason ? ` (${e.reason})` : ''}</li>)}
          </ul>
        </Section>
      )}
    </div>
  )
}