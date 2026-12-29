import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, fmtNum } from '@/components/personal/ui'
import CourseRow from '@/components/personal/CourseRow'
import ImportPanel from '@/components/personal/ImportPanel'
import { addCourseAction, saveTermAction, deleteTermAction } from '../../actions'

export const dynamic = 'force-dynamic'

export default async function SemesterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data: sum } = await c.rpc('personal_student_summary')
  const sems = ((sum as any)?.semesters ?? []) as any[]
  const sem = sems.find(x => x.term.id === id)
  if (!sem) notFound()
  const { data: td } = await c.from('personal_student_terms').select('start_date, end_date').eq('id', id).maybeSingle()
  const { data: ent } = await c.rpc('personal_entitlement_status', { p_product: 'student_semester', p_period: id })
  const unlocked = (ent as any)?.entitled === true
  const { data: scales } = await c.from('personal_grading_scales').select('id, name').is('archived_at', null).order('name')
  const courseIds = (sem.courses as any[]).map(x => x.id)
  const { data: ev } = courseIds.length ? await c.from('personal_evidence').select('id, course_id, file_name').in('course_id', courseIds) : { data: [] }
  const letters: string[] = ((sem.term.scale?.bands ?? []) as any[]).map(b => String(b.letter))
  const B = `/my-academics/semesters/${id}`
  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <Link href="/my-academics/semesters" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Semesters</Link>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h1 className="page-title">{sem.term.session} {sem.term.name}</h1><p className="page-subtitle">{sem.term.level ? `Level ${sem.term.level} \u00b7 ` : ''}Grading: {sem.term.scale?.name ?? 'none chosen'}</p></div>
        <div className="flex gap-4 text-sm"><span>GPA <strong>{sem.gpa != null ? fmtNum(sem.gpa) : '-'}</strong></span><span>CGPA to date <strong>{sem.cgpa_to_date != null ? fmtNum(sem.cgpa_to_date) : '-'}</strong></span><span>Credits {sem.credits != null ? fmtNum(sem.credits, 1) : '-'}</span></div>
        {(sem.courses as any[]).length > 0 && (
          <div className="flex flex-wrap gap-2">
            {unlocked ? (
              <Link href="/my-academics/reports" className="btn-primary btn-sm btn">Open full report</Link>
            ) : (
              <>
                <a href={`/api/my-academics/semesters/${id}/preview-pdf`} target="_blank" rel="noreferrer" className="btn-secondary btn-sm btn">Preview report (free)</a>
                <Link href="/my-academics/reports" className="btn-primary btn-sm btn">Unlock full report</Link>
              </>
            )}
          </div>
        )}
      </div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      <Section title="Courses and grades" hint="Changes save automatically a moment after you stop typing. Score: type your mark and we find the grade. Grade: pick the letter if you do not have the score. Special: incomplete, deferred, withdrawn or exempt courses stay out of your GPA.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="py-2 pr-2">Code</th><th className="pr-2">Title</th><th className="pr-2">Units</th><th className="pr-2">Result</th><th className="pr-2">Grade</th><th className="pr-2">Points</th><th className="pr-2">Trust</th><th className="pr-2"></th><th></th></tr></thead>
            <tbody>
              {(sem.courses as any[]).map(co => (
                <CourseRow key={co.id} course={co} termId={id} letters={letters} back={B}
                  files={((ev ?? []) as any[]).filter(e => e.course_id === co.id).map(e => ({ id: e.id, file_name: e.file_name }))} />
              ))}
            </tbody>
          </table>
          {(sem.courses as any[]).length === 0 && <p className="py-4 text-sm text-ink-faint">No courses yet. Add the first one below.</p>}
        </div>
      </Section>

      <Section title="Add a course">
        <form action={addCourseAction} className="grid gap-2 md:grid-cols-6 items-end">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="term_id" value={id} />
          <input name="code" required placeholder="Code, e.g. MTH101" className="input input-sm" />
          <input name="title" placeholder="Title" className="input input-sm md:col-span-2" />
          <input name="credit_unit" required type="number" step="0.5" min="0.5" defaultValue="3" className="input input-sm" title="Credit units" />
          <input type="hidden" name="mode" value="score" />
          <input name="score" type="number" step="0.01" min="0" placeholder="Score (optional)" className="input input-sm" />
          <button type="submit" className="btn-primary btn-sm btn">Add course</button>
        </form>
        <p className="text-xs text-ink-faint">To enter a letter grade instead of a score, add the course, then switch its box to Grade.</p>
      </Section>

      <Section title="Import courses from a spreadsheet" hint="Choose an Excel or CSV file, or paste rows. Columns: code, title, credit units, then a score or a grade (both optional). Missing titles and credit units are taken from your catalogue. Preview shows problems without saving anything.">
        <ImportPanel kind="courses" termId={id} placeholder={'code,title,credit_unit,score\nMTH101,Calculus I,3,62\nPHY101,Mechanics,3,'} />
      </Section>

      <Section title="Semester settings">
        <form action={saveTermAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={id} />
          <input name="session" defaultValue={sem.term.session} className="input input-sm" aria-label="Session" /><input name="name" defaultValue={sem.term.name} className="input input-sm" aria-label="Semester name" />
          <input name="semester_no" type="number" min="1" max="6" defaultValue={sem.term.semester_no ?? ''} className="input input-sm" aria-label="Semester number" /><input name="level" defaultValue={sem.term.level ?? ''} className="input input-sm" aria-label="Level" />
          <select name="scale_id" defaultValue={sem.term.scale?.id ?? ''} className="input input-sm" aria-label="Grading scale">{((scales ?? []) as any[]).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Start date</label><input name="start_date" type="date" required defaultValue={td?.start_date ?? ''} className="input input-sm" /></div>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">End date</label><input name="end_date" type="date" required defaultValue={td?.end_date ?? ''} className="input input-sm" /></div>
          <button type="submit" className="btn-secondary btn-sm btn">Save</button>
        </form>
        <p className="text-xs text-ink-faint">Dates move sometimes, for example after a strike or a postponed exam. Change them here whenever your school's calendar changes.</p>
        <form action={deleteTermAction} className="pt-2"><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={id} /><button type="submit" className="text-xs text-red-600 hover:underline">Delete this semester and its courses</button></form>
      </Section>
    </div>
  )
}
