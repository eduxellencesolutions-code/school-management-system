import ComponentsForm from '@/components/personal/ComponentsForm'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill, fmtNum } from '@/components/personal/ui'
import { saveCourseAction, saveComponentsAction, enrolAllAction, enrolSelectedAction, unenrolAction } from '../../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function CoursePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.soloLecturerCoursesIdPage')
  const { id } = await params
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data: gb, error } = await c.rpc('personal_course_gradebook', { p_course_id: id })
  if (error || !gb) notFound()
  const g = gb as any
  const course = g.course
  const locked = course.status === 'finalised'
  const { data: terms } = await c.from('personal_terms').select('id, name, session_id').order('created_at', { ascending: false })
  const { data: scales } = await c.from('personal_grading_scales').select('id, name').is('archived_at', null).order('name')
  const { data: roster } = await c.from('personal_students').select('id, matric_no, full_name, status').eq('status', 'active').order('full_name')
  const enrolledIds = new Set((g.students as any[]).map(s => s.student_id))
  const notEnrolled = ((roster ?? []) as any[]).filter(s => !enrolledIds.has(s.id))
  const comps = g.components as any[]
  const B = `/solo-lecturer/courses/${id}`
  const rowsCount = Math.max(comps.length + 3, 4)
  const weightOk = Math.abs(Number(g.weight_total) - 100) < 0.001

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <Link href="/solo-lecturer/courses" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tx('courses')}</Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className="page-title">{course.code}: {course.title}</h1><p className="page-subtitle">{course.term} &middot; {course.credit_unit} {tx('creditUnitS')} {g.scale?.name ?? tx('noGradingScale')}</p></div>
        <div className="flex items-center gap-3"><Pill tone={locked ? 'green' : 'blue'}>{course.status}</Pill><Link href={`${B}/connect`} className="btn-secondary btn-sm btn">{tx('studentsAndRelease')}</Link><Link href={`${B}/scores`} className="btn-primary btn-sm btn">{tx('scoresAndResults')}</Link></div>
      </div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {locked && <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{tx('thisCourseIsFinalisedReopen')}</p>}

      <Section title={tx('courseDetails')}>
        <form action={saveCourseAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={id} />
          <select name="term_id" defaultValue={course.term_id} disabled={locked} className="input input-sm">{((terms ?? []) as any[]).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <input name="code" defaultValue={course.code} disabled={locked} className="input input-sm" />
          <input name="title" defaultValue={course.title} disabled={locked} className="input input-sm md:col-span-2" />
          <input name="credit_unit" type="number" step="0.5" defaultValue={course.credit_unit} disabled={locked} className="input input-sm" />
          <input name="level" defaultValue={course.level ?? ''} disabled={locked} placeholder={tx('level')} className="input input-sm" />
          <input name="programme" defaultValue={course.programme ?? ''} disabled={locked} placeholder={tx('programme')} className="input input-sm" />
          <select name="scale_id" defaultValue={course.scale_id ?? ''} disabled={locked} className="input input-sm"><option value="">{tx('noScale')}</option>{((scales ?? []) as any[]).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          {!locked && <button type="submit" className="btn-secondary btn-sm btn">{tx('saveDetails')}</button>}
        </form>
      </Section>

      <Section title={tx('assessmentComponents')} hint="Split the 100 marks between the parts of your assessment, for example Continuous assessment 30 and Exam 70. A student's total is the sum of their marks in each part. The parts must add up to 100 before you can finalise.">
        <ComponentsForm action={saveComponentsAction} back={B} courseId={id} locked={locked} initial={comps as any[]} />
      </Section>

      <Section title={`Students in this course (${(g.students as any[]).length})`}>
        <ul className="text-sm flex flex-col divide-y divide-surface-100">
          {(g.students as any[]).map(s => (
            <li key={s.student_id} className="py-1.5 flex items-center justify-between">
              <span>{s.matric_no}: {s.name}</span>
              {!locked && (
                <form action={unenrolAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} /><input type="hidden" name="student_id" value={s.student_id} />
                  <button type="submit" className="text-xs text-red-600 hover:underline">{tx('remove')}</button></form>
              )}
            </li>
          ))}
          {(g.students as any[]).length === 0 && <li className="py-2 text-ink-faint">{tx('noStudentsEnrolledYet')}</li>}
        </ul>
        {!locked && notEnrolled.length > 0 && (
          <div className="border-t border-surface-100 pt-3 flex flex-col gap-3">
            <form action={enrolAllAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} /><button type="submit" className="btn-secondary btn-sm btn">{tx('enrolMyWholeRoster')}{notEnrolled.length} {tx('notYetEnrolled')}</button></form>
            <form action={enrolSelectedAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} />
              <div className="max-h-48 overflow-y-auto border border-surface-200 rounded p-2 grid gap-1 md:grid-cols-2 text-sm">
                {notEnrolled.map(s => <label key={s.id} className="flex items-center gap-2"><input type="checkbox" name="student_ids" value={s.id} /> {s.matric_no}: {s.full_name}</label>)}
              </div>
              <div><button type="submit" className="btn-secondary btn-sm btn">{tx('enrolTickedStudents')}</button></div>
            </form>
          </div>
        )}
        {!locked && notEnrolled.length === 0 && (g.students as any[]).length === 0 && <p className="text-xs text-ink-faint">{tx('addStudentsToYourRoster')}</p>}
      </Section>
    </div>
  )
}