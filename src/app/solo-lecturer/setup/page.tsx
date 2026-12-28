import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { chooseScaleAction, makeDefaultScaleAction, setupTermAction, setupCourseAction } from '../setup-actions'
import { importStudentsAction } from '../actions'
import TemplateLink from '@/components/personal/TemplateLink'

export const dynamic = 'force-dynamic'

const PRESETS: { key: string; title: string; lead: string; rows: string[]; note?: string }[] = [
  { key: 'five_point', title: '5-point scale', lead: 'An A is worth 5 points. Used by most Nigerian universities.', rows: ['A 70-100 = 5', 'B 60-69 = 4', 'C 50-59 = 3', 'D 45-49 = 2', 'E 40-44 = 1', 'F 0-39 = 0'] },
  { key: 'four_point', title: '4-point scale', lead: 'An A is worth 4 points. Common in polytechnics and colleges.', rows: ['A 70-100 = 4', 'AB 65-69 = 3.5', 'B 60-64 = 3', 'BC 55-59 = 2.5', 'C 50-54 = 2', 'CD 45-49 = 1.5', 'D 40-44 = 1', 'F 0-39 = 0'] },
  { key: 'seven_point_8', title: '7-point scale (eight grades)', lead: 'An A is worth 7 points, with plus and minus grades.', rows: ['A 70-100 = 7', 'A- 65-69 = 6', 'B+ 60-64 = 5', 'B 55-59 = 4', 'C+ 50-54 = 3', 'C 45-49 = 2', 'D 40-44 = 1', 'F 0-39 = 0'], note: 'Letters below B are examples. Edit them under Grading rules if yours differ.' },
  { key: 'seven_point_6', title: '7-point scale (six grades)', lead: 'An A is worth 7 points, with plain letters A to F.', rows: ['A 70-100 = 7', 'B 60-69 = 6', 'C 50-59 = 5', 'D 45-49 = 4', 'E 40-44 = 3', 'F 0-39 = 0'] },
]

function suggestedSession(): string {
  const now = new Date()
  const y = now.getFullYear()
  return now.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}

export default async function SetupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, is_default').is('archived_at', null).order('created_at')
  const { data: terms } = await c.from('personal_terms').select('id, name, session_id').order('created_at', { ascending: false })
  const { data: sessions } = await c.from('personal_sessions').select('id, name')
  const { data: courses } = await c.from('personal_courses').select('id, code, title').order('created_at', { ascending: false })
  const scaleList = (scales ?? []) as any[]
  const termList = (terms ?? []) as any[]
  const courseList = (courses ?? []) as any[]
  const sessionName = new Map(((sessions ?? []) as any[]).map(x => [x.id, x.name]))
  const def = scaleList.find(x => x.is_default)
  const hasScale = scaleList.length > 0
  const hasTerm = termList.length > 0
  const hasCourse = courseList.length > 0
  const current = !hasScale ? 1 : !hasTerm ? 2 : !hasCourse ? 3 : 4

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">Set up in four short steps</h1>
        <p className="page-subtitle">You can change everything later. Nothing here costs anything.</p>
        <Link href="/solo-lecturer/ai-setup" className="btn-secondary btn-sm btn w-fit">Set up with AI</Link>
      </div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      <Section title={`1. Pick your grading scale ${hasScale ? '(done)' : ''}`} hint="A grading scale turns a student's total mark into a letter and grade points. To choose, look at what an A is worth at your institution, then pick the matching card.">
        {hasScale && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>Your default: <strong>{def?.name ?? 'none chosen'}</strong></span>
            {scaleList.length > 1 && (
              <form action={makeDefaultScaleAction} className="flex items-center gap-2">
                <select name="id" defaultValue={def?.id ?? ''} className="input input-sm">{scaleList.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <button type="submit" className="btn-secondary btn-sm btn">Make default</button>
              </form>
            )}
          </div>
        )}
        {(current === 1 || sp.scale === 'more') ? (
          <div className="grid gap-3 md:grid-cols-2">
            {PRESETS.map(p => (
              <div key={p.key} className="border border-surface-200 rounded p-3 flex flex-col gap-2">
                <div><p className="font-medium text-sm text-ink">{p.title}</p><p className="text-xs text-ink-muted">{p.lead}</p></div>
                <p className="text-[11px] text-ink-faint leading-relaxed">{p.rows.join('  |  ')}</p>
                {p.note && <p className="text-[11px] text-amber-700">{p.note}</p>}
                <form action={chooseScaleAction}><input type="hidden" name="key" value={p.key} /><button type="submit" className="btn-primary btn-sm btn">Use this scale</button></form>
              </div>
            ))}
            <div className="border border-dashed border-surface-300 rounded p-3 flex flex-col gap-2">
              <p className="font-medium text-sm text-ink">Mine is different</p>
              <p className="text-xs text-ink-muted">Type your own marks and grade points. The system checks for gaps and overlaps.</p>
              <Link href="/solo-lecturer/grading" className="btn-secondary btn-sm btn w-fit">Build my own scale</Link>
            </div>
          </div>
        ) : (
          <Link href="/solo-lecturer/setup?scale=more" className="text-xs text-brand-600 hover:underline">Add or switch to another scale</Link>
        )}
        <p className="text-[11px] text-ink-faint">These are common examples. Confirm the bands with your department before issuing results.</p>
      </Section>

      <Section title={`2. Create your session and term ${hasTerm ? '(done)' : ''}`} hint="A session is the academic year. A term (or semester) is the period you will later pay for when you generate reports.">
        {hasTerm && <p className="text-sm text-ink-muted">You have: {termList.slice(0, 3).map(t => `${sessionName.get(t.session_id) ?? ''} ${t.name}`).join(', ')}. Manage them under <Link href="/solo-lecturer/sessions" className="text-brand-600 hover:underline">Sessions</Link>.</p>}
        {hasScale && (current === 2 || !hasTerm) && (
          <form action={setupTermAction} className="grid gap-2 md:grid-cols-3 items-end">
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Academic session</label><input name="session_name" required defaultValue={suggestedSession()} className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Semesters in one session</label><select name="expected" required defaultValue="" className="input input-sm"><option value="" disabled>Choose</option>{[1, 2, 3, 4, 5, 6].map(x => <option key={x} value={x}>{x}</option>)}</select></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Term or semester</label><input name="term_name" required defaultValue="First semester" className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Semester number</label><select name="semester_no" defaultValue="1" className="input input-sm"><option value="">Not applicable</option>{[1, 2, 3, 4].map(x => <option key={x} value={x}>{x}</option>)}</select></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Start date</label><input name="term_start" type="date" required className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">End date</label><input name="term_end" type="date" required className="input input-sm" /></div>
            <button type="submit" className="btn-primary btn-sm btn">Create</button>
          </form>
        )}
        {!hasScale && <p className="text-xs text-ink-faint">Pick a grading scale first.</p>}
      </Section>

      <Section title={`3. Add your first course ${hasCourse ? '(done)' : ''}`} hint="Choose how the marks are split. Most courses use continuous assessment (CA) plus an exam. You can edit the split later.">
        {hasCourse && <p className="text-sm text-ink-muted">Latest course: {courseList[0].code} {courseList[0].title}. <Link href={`/solo-lecturer/courses/${courseList[0].id}`} className="text-brand-600 hover:underline">Open it</Link></p>}
        {hasTerm && (current === 3 || !hasCourse) && (
          <form action={setupCourseAction} className="grid gap-2 md:grid-cols-4 items-end">
            <select name="term_id" required defaultValue={termList[0]?.id ?? ''} className="input input-sm md:col-span-2">{termList.map(t => <option key={t.id} value={t.id}>{sessionName.get(t.session_id) ?? ''}: {t.name}</option>)}</select>
            <input name="code" required placeholder="Course code, e.g. MTH101" className="input input-sm" />
            <input name="title" required placeholder="Course title" className="input input-sm md:col-span-2" />
            <input name="credit_unit" required type="number" step="0.5" min="0.5" defaultValue="3" className="input input-sm" title="Credit units" />
            <input name="level" placeholder="Level, e.g. 100" className="input input-sm" />
            <select name="pattern" defaultValue="30_70" className="input input-sm md:col-span-2">
              <option value="30_70">30 for continuous assessment, 70 for the exam</option>
              <option value="40_60">40 for continuous assessment, 60 for the exam</option>
              <option value="100">One score out of 100</option>
              <option value="none">I will set the split myself</option>
            </select>
            <button type="submit" className="btn-primary btn-sm btn">Create course</button>
          </form>
        )}
        {!hasTerm && <p className="text-xs text-ink-faint">Create a session and term first.</p>}
      </Section>

      <Section title="4. Add your students" hint="Paste or upload a list with matric number and name. You can also do this later from the Students page.">
        {hasCourse ? (
          <>
            <TemplateLink fileName="students_template.csv" headers={['matric_no', 'name', 'programme', 'level', 'email']} />
          <form action={importStudentsAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value="/solo-lecturer/setup" />
              <input type="file" name="file" accept=".csv,.txt,text/csv" className="text-sm" />
              <textarea name="text" rows={3} placeholder={'matric,name\nU2026/001,Ada Okafor\nU2026/002,Bayo Adeyemi'} className="input font-mono text-xs" />
              <div><button type="submit" className="btn-secondary btn-sm btn">Add students</button></div>
            </form>
            <p className="text-sm text-ink-muted">Then open your course to enrol them, set the score columns and start entering marks: <Link href={`/solo-lecturer/courses/${courseList[0].id}`} className="text-brand-600 hover:underline">Go to {courseList[0].code}</Link>.</p>
          </>
        ) : <p className="text-xs text-ink-faint">Add a course first.</p>}
      </Section>
      {current === 4 && <p className="text-xs text-green-700">Setup complete. <Pill tone="green">Ready</Pill></p>}
    </div>
  )
}
