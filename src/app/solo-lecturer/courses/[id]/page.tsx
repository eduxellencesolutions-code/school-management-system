import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill, fmtNum } from '@/components/personal/ui'
import { saveCourseAction, saveComponentsAction, enrolAllAction, enrolSelectedAction, unenrolAction } from '../../actions'

export const dynamic = 'force-dynamic'

export default async function CoursePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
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
      <Link href="/solo-lecturer/courses" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Courses</Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className="page-title">{course.code}: {course.title}</h1><p className="page-subtitle">{course.term} &middot; {course.credit_unit} credit unit(s) &middot; {g.scale?.name ?? 'No grading scale'}</p></div>
        <div className="flex items-center gap-3"><Pill tone={locked ? 'green' : 'blue'}>{course.status}</Pill><Link href={`${B}/connect`} className="btn-secondary btn-sm btn">Students and release</Link><Link href={`${B}/scores`} className="btn-primary btn-sm btn">Scores and results</Link></div>
      </div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {locked && <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">This course is finalised. Reopen it from the Scores page, with a reason, to change anything.</p>}

      <Section title="Course details">
        <form action={saveCourseAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={id} />
          <select name="term_id" defaultValue={course.term_id} disabled={locked} className="input input-sm">{((terms ?? []) as any[]).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <input name="code" defaultValue={course.code} disabled={locked} className="input input-sm" />
          <input name="title" defaultValue={course.title} disabled={locked} className="input input-sm md:col-span-2" />
          <input name="credit_unit" type="number" step="0.5" defaultValue={course.credit_unit} disabled={locked} className="input input-sm" />
          <input name="level" defaultValue={course.level ?? ''} disabled={locked} placeholder="Level" className="input input-sm" />
          <input name="programme" defaultValue={course.programme ?? ''} disabled={locked} placeholder="Programme" className="input input-sm" />
          <select name="scale_id" defaultValue={course.scale_id ?? ''} disabled={locked} className="input input-sm"><option value="">No scale</option>{((scales ?? []) as any[]).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          {!locked && <button type="submit" className="btn-secondary btn-sm btn">Save details</button>}
        </form>
      </Section>

      <Section title="Assessment components" hint="For example Continuous assessment (max 30, weight 30) and Exam (max 70, weight 70). Weights must add up to 100 before you can finalise. Leave a row blank to ignore it; removing a component deletes its scores.">
        <form action={saveComponentsAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} />
          <div className="grid grid-cols-12 gap-2 text-xs text-ink-faint"><span className="col-span-6">Name</span><span className="col-span-3">Maximum score</span><span className="col-span-3">Weight (out of 100)</span></div>
          {Array.from({ length: rowsCount }).map((_, i) => {
            const cp = comps[i]
            return (
              <div key={i} className="grid grid-cols-12 gap-2">
                <input type="hidden" name={`c_id_${i}`} value={cp?.id ?? ''} />
                <input name={`c_name_${i}`} defaultValue={cp?.name ?? ''} disabled={locked} className="input input-sm col-span-6" />
                <input name={`c_max_${i}`} type="number" step="0.01" defaultValue={cp?.max_score ?? ''} disabled={locked} className="input input-sm col-span-3" />
                <input name={`c_weight_${i}`} type="number" step="0.01" defaultValue={cp?.weight ?? ''} disabled={locked} className="input input-sm col-span-3" />
              </div>
            )
          })}
          <p className={`text-xs ${weightOk ? 'text-green-700' : 'text-amber-700'}`}>Weights add up to {fmtNum(g.weight_total)}{weightOk ? '.' : '. They must add up to 100.'}</p>
          {!locked && <div><button type="submit" className="btn-primary btn-sm btn">Save components</button></div>}
        </form>
      </Section>

      <Section title={`Students in this course (${(g.students as any[]).length})`}>
        <ul className="text-sm flex flex-col divide-y divide-surface-100">
          {(g.students as any[]).map(s => (
            <li key={s.student_id} className="py-1.5 flex items-center justify-between">
              <span>{s.matric_no}: {s.name}</span>
              {!locked && (
                <form action={unenrolAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} /><input type="hidden" name="student_id" value={s.student_id} />
                  <button type="submit" className="text-xs text-red-600 hover:underline">Remove</button></form>
              )}
            </li>
          ))}
          {(g.students as any[]).length === 0 && <li className="py-2 text-ink-faint">No students enrolled yet.</li>}
        </ul>
        {!locked && notEnrolled.length > 0 && (
          <div className="border-t border-surface-100 pt-3 flex flex-col gap-3">
            <form action={enrolAllAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} /><button type="submit" className="btn-secondary btn-sm btn">Enrol my whole roster ({notEnrolled.length} not yet enrolled)</button></form>
            <form action={enrolSelectedAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} />
              <div className="max-h-48 overflow-y-auto border border-surface-200 rounded p-2 grid gap-1 md:grid-cols-2 text-sm">
                {notEnrolled.map(s => <label key={s.id} className="flex items-center gap-2"><input type="checkbox" name="student_ids" value={s.id} /> {s.matric_no}: {s.full_name}</label>)}
              </div>
              <div><button type="submit" className="btn-secondary btn-sm btn">Enrol ticked students</button></div>
            </form>
          </div>
        )}
        {!locked && notEnrolled.length === 0 && (g.students as any[]).length === 0 && <p className="text-xs text-ink-faint">Add students to your roster first on the Students page.</p>}
      </Section>
    </div>
  )
}