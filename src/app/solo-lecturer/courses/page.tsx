import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { saveCourseAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function CoursesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data: courses } = await c.from('personal_courses').select('id, term_id, code, title, credit_unit, level, status').eq('taught_by_me', true).order('code')
  const { data: terms } = await c.from('personal_terms').select('id, name, session_id').order('created_at', { ascending: false })
  const { data: sessions } = await c.from('personal_sessions').select('id, name')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, is_default').is('archived_at', null).order('name')
  const { data: enr } = await c.from('personal_enrollments').select('course_id')
  const sessionName = new Map(((sessions ?? []) as any[]).map(s => [s.id, s.name]))
  const counts = new Map<string, number>()
  for (const e of (enr ?? []) as any[]) counts.set(e.course_id, (counts.get(e.course_id) ?? 0) + 1)
  const termList = (terms ?? []) as any[]
  const B = '/solo-lecturer/courses'
  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div><h1 className="page-title">My Teaching</h1><p className="page-subtitle">Only the courses you personally teach. Open a course to set up its assessment components, enrol students and enter scores. Courses taught by other lecturers are in <Link href="/solo-lecturer/level" className="text-brand-600 hover:underline">Level Coordination</Link>.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {termList.length === 0 ? (
        <p className="text-sm text-ink-muted">Create a session and a term first under <Link href="/solo-lecturer/sessions" className="text-brand-600 hover:underline">Sessions</Link>.</p>
      ) : (
        <Section title="New course">
          <form action={saveCourseAction} className="grid gap-2 md:grid-cols-4 items-end">
            <input type="hidden" name="back" value={B} />
            <select name="term_id" required className="input input-sm md:col-span-2"><option value="">Term</option>{termList.map(t => <option key={t.id} value={t.id}>{sessionName.get(t.session_id) ?? ''}: {t.name}</option>)}</select>
            <input name="code" required placeholder="Course code, e.g. MTH101" className="input input-sm" />
            <input name="title" required placeholder="Course title" className="input input-sm" />
            <input name="credit_unit" required type="number" step="0.5" min="0.5" placeholder="Credit units" className="input input-sm" />
            <input name="level" placeholder="Level" className="input input-sm" />
            <input name="programme" placeholder="Programme" className="input input-sm" />
            <select name="scale_id" className="input input-sm"><option value="">Scale from term</option>{((scales ?? []) as any[]).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <button type="submit" className="btn-primary btn-sm btn">Create course</button>
          </form>
        </Section>
      )}
      {termList.map(t => {
        const list = ((courses ?? []) as any[]).filter(x => x.term_id === t.id)
        if (list.length === 0) return null
        return (
          <Section key={t.id} title={`${sessionName.get(t.session_id) ?? ''}: ${t.name}`}>
            <ul className="flex flex-col divide-y divide-surface-100 text-sm">
              {list.map(x => (
                <li key={x.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <span><Link href={`${B}/${x.id}`} className="font-medium hover:underline">{x.code}</Link> {x.title} <span className="text-xs text-ink-faint">{x.credit_unit} unit(s), {counts.get(x.id) ?? 0} student(s)</span></span>
                  <span className="flex items-center gap-3"><Pill tone={x.status === 'finalised' ? 'green' : 'blue'}>{x.status}</Pill><Link href={`${B}/${x.id}/scores`} className="text-xs text-brand-600 hover:underline">Scores</Link></span>
                </li>
              ))}
            </ul>
          </Section>
        )
      })}
    </div>
  )
}