import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, fmtNum } from '@/components/personal/ui'
import { REPEAT_RULES } from '@/lib/personal/presets'
import { setPolicyAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function GpaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.rpc('personal_student_summary')
  const sm = (data ?? {}) as Record<string, any>
  const sems = (sm.semesters ?? []) as any[]
  const tot = sm.totals ?? {}
  const cars = (sm.carryovers ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">GPA and CGPA</h1><p className="page-subtitle">Calculated from the courses you have entered. Nothing is estimated: a course with no result yet is left out until you add it.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {sm.gpa_applicable === false && <p className="rounded border border-surface-200 bg-surface-50 p-3 text-sm text-ink-muted">Your programme is research-only, so no GPA or CGPA is calculated. Track your progress under <Link href="/my-academics/research" className="text-brand-600 hover:underline">Research</Link>.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card p-4"><p className="text-xs text-ink-faint">CGPA</p><p className="text-3xl font-semibold text-ink">{tot.cgpa != null ? fmtNum(tot.cgpa) : '-'}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">Credits counted</p><p className="text-2xl font-semibold text-ink">{fmtNum(tot.credits_counted ?? 0, 1)}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">Credits earned</p><p className="text-2xl font-semibold text-ink">{fmtNum(tot.credits_earned ?? 0, 1)}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">Repeat attempts</p><p className="text-2xl font-semibold text-ink">{tot.repeat_attempts ?? 0}</p></div>
      </div>
      {sm.mixed_scales && <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Some of your semesters use grading scales with different maximum points. A CGPA that combines them is not a like-for-like average. If your institution changed scale, check each semester&apos;s scale under <Link href="/my-academics/semesters" className="underline">Semesters</Link>.</p>}
      <Section title="By semester">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="py-2">Semester</th><th>Credits</th><th>GPA</th><th>CGPA to date</th></tr></thead>
          <tbody>
            {sems.map(s => (
              <tr key={s.term.id} className="border-b border-surface-50"><td className="py-1.5"><Link href={`/my-academics/semesters/${s.term.id}`} className="hover:underline">{s.term.session} {s.term.name}</Link></td><td>{s.credits != null ? fmtNum(s.credits, 1) : '-'}</td><td>{s.gpa != null ? fmtNum(s.gpa) : '-'}</td><td>{s.cgpa_to_date != null ? fmtNum(s.cgpa_to_date) : '-'}</td></tr>
            ))}
            {sems.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-ink-faint">Add a semester to see your GPA.</td></tr>}
          </tbody>
        </table>
      </Section>
      <Section title="Carryovers" hint="Courses you failed and have not yet passed.">
        {cars.length === 0 ? <p className="text-sm text-ink-faint">None. Well done.</p> : (
          <ul className="text-sm flex flex-col gap-1">{cars.map(x => <li key={x.code}>{x.code}{x.title ? `: ${x.title}` : ''} <span className="text-xs text-ink-faint">({x.attempts} attempt{x.attempts > 1 ? 's' : ''})</span></li>)}</ul>
        )}
      </Section>
      <Section title="How repeated courses count" hint="Pick the rule your institution uses. Your CGPA and carryovers update straight away.">
        <form action={setPolicyAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value="/my-academics/gpa" />
          {REPEAT_RULES.map(r => (
            <label key={r.value} className="flex items-start gap-2 text-sm"><input type="radio" name="rule" value={r.value} defaultChecked={sm.attempt_rule === r.value} className="mt-1" /><span><strong>{r.title}.</strong> <span className="text-ink-muted">{r.text}</span></span></label>
          ))}
          <div><button type="submit" className="btn-secondary btn-sm btn">Save rule</button></div>
        </form>
      </Section>
    </div>
  )
}