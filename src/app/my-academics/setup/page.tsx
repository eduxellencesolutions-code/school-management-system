import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { PRESETS, REPEAT_RULES, suggestedSession } from '@/lib/personal/presets'
import { chooseScaleAction, makeDefaultScaleAction, setPolicyAction, saveTermAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function StudentSetupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c, profile } = await requirePersonal('student')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, is_default').is('archived_at', null).order('created_at')
  const { data: terms } = await c.from('personal_student_terms').select('id, session_name, name').order('created_at', { ascending: false })
  const scaleList = (scales ?? []) as any[]
  const termList = (terms ?? []) as any[]
  const def = scaleList.find(x => x.is_default)
  const hasScale = scaleList.length > 0
  const hasTerm = termList.length > 0
  const rule = String(profile?.attempt_rule ?? 'all_attempts')
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">Set up in four short steps</h1>
        <p className="page-subtitle">Nothing here costs anything, and you can change every answer later.</p>
        <Link href="/my-academics/ai-setup" className="btn-secondary btn-sm btn w-fit">Set up with AI</Link>
      </div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      <div className="card p-5 text-sm text-ink-muted flex flex-col gap-1">
        <p className="font-semibold text-ink">What are GPA and CGPA?</p>
        <p><strong>GPA</strong> is your average grade for one semester. Each course grade is turned into points (for example an A is worth 5 on a 5-point scale), and courses with more credit units count for more.</p>
        <p><strong>CGPA</strong> is the same average across all your semesters so far. It is the number your degree class is based on.</p>
      </div>

      <Section title={`1. Choose your grading scale ${hasScale ? '(done)' : ''}`} hint="Your scale is how your institution turns a score into a grade. Look at what an A is worth at your school, then pick the card that matches. Not sure? Ask your department or look at your handbook.">
        {hasScale && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>Your default scale: <strong>{def?.name ?? 'none chosen'}</strong></span>
            {scaleList.length > 1 && (
              <form action={makeDefaultScaleAction} className="flex items-center gap-2">
                <input type="hidden" name="back" value="/my-academics/setup" />
                <select name="id" defaultValue={def?.id ?? ''} className="input input-sm">{scaleList.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <button type="submit" className="btn-secondary btn-sm btn">Make default</button>
              </form>
            )}
          </div>
        )}
        {(!hasScale || pickParam(sp, 'scale') === 'more') ? (
          <div className="grid gap-3 md:grid-cols-2">
            {PRESETS.map(p => (
              <div key={p.key} className="border border-surface-200 rounded p-3 flex flex-col gap-2">
                <div><p className="font-medium text-sm text-ink">{p.title}</p><p className="text-xs text-ink-muted">{p.lead}</p></div>
                <p className="text-[11px] text-ink-faint leading-relaxed">{p.rows.join('  |  ')}</p>
                {p.note && <p className="text-[11px] text-amber-700">{p.note}</p>}
                <form action={chooseScaleAction}><input type="hidden" name="back" value="/my-academics/setup" /><input type="hidden" name="key" value={p.key} /><button type="submit" className="btn-primary btn-sm btn">Use this scale</button></form>
              </div>
            ))}
            <div className="border border-dashed border-surface-300 rounded p-3 flex flex-col gap-2">
              <p className="font-medium text-sm text-ink">Mine is different</p>
              <p className="text-xs text-ink-muted">Type your own marks and grade points. The system checks for gaps and overlaps.</p>
              <Link href="/my-academics/grading" className="btn-secondary btn-sm btn w-fit">Build my own scale</Link>
            </div>
          </div>
        ) : <Link href="/my-academics/setup?scale=more" className="text-xs text-brand-600 hover:underline">Add or switch to another scale</Link>}
        <p className="text-[11px] text-ink-faint">Some institutions changed their scale during a programme. You can give each semester its own scale when you create it.</p>
      </Section>

      <Section title="2. How does your school treat repeated courses?" hint="This only matters if you have ever repeated a course. If you are not sure, leave the first option, which is the most common.">
        <form action={setPolicyAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value="/my-academics/setup" />
          {REPEAT_RULES.map(r => (
            <label key={r.value} className="flex items-start gap-2 text-sm"><input type="radio" name="rule" value={r.value} defaultChecked={rule === r.value} className="mt-1" /><span><strong>{r.title}.</strong> <span className="text-ink-muted">{r.text}</span></span></label>
          ))}
          <div><button type="submit" className="btn-secondary btn-sm btn">Save this rule</button></div>
        </form>
      </Section>

      <Section title={`3. Add your first semester ${hasTerm ? '(done)' : ''}`} hint="Write the session like 2025/2026. Add one semester at a time, starting with any you have already finished.">
        {hasTerm && <p className="text-sm text-ink-muted">You have: {termList.slice(0, 3).map(t => `${t.session_name} ${t.name}`).join(', ')}. Manage them under <Link href="/my-academics/semesters" className="text-brand-600 hover:underline">Semesters</Link>.</p>}
        {hasScale ? (
          <form action={saveTermAction} className="grid gap-2 md:grid-cols-4 items-end">
            <input type="hidden" name="back" value="/my-academics/setup" /><input type="hidden" name="go" value="semester" />
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Session</label><input name="session" required defaultValue={suggestedSession()} className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Semester</label><input name="name" required defaultValue="First semester" className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Semester number</label><select name="semester_no" defaultValue="1" className="input input-sm"><option value="">Not applicable</option>{[1, 2, 3, 4].map(x => <option key={x} value={x}>{x}</option>)}</select></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Level</label><input name="level" placeholder="e.g. 100" className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Start date</label><input name="start_date" type="date" required className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">End date</label><input name="end_date" type="date" required className="input input-sm" /></div>
            <button type="submit" className="btn-primary btn-sm btn">Add and open</button>
          </form>
        ) : <p className="text-xs text-ink-faint">Choose a grading scale first.</p>}
      </Section>

      <Section title="4. Add your courses and grades" hint="Open a semester and add its courses.">
        <ul className="text-sm text-ink-muted list-disc list-inside flex flex-col gap-1">
          <li>If you know your <strong>score</strong>, type it. We find the grade for you using your scale.</li>
          <li>If you only know the <strong>letter grade</strong>, switch the box to Grade and pick it.</li>
          <li>For an incomplete, deferred, withdrawn or exempt course, choose Special. It will not count in your GPA.</li>
          <li>Everything saves automatically as you type. Attach a result slip as evidence to raise the trust label on a grade.</li>
        </ul>
        {hasTerm ? <Link href={`/my-academics/semesters/${termList[0].id}`} className="btn-primary btn-sm btn w-fit">Open {termList[0].session_name} {termList[0].name}</Link> : <p className="text-xs text-ink-faint">Add a semester first.</p>}
        {hasTerm && <Pill tone="green">Almost done</Pill>}
      </Section>
    </div>
  )
}
