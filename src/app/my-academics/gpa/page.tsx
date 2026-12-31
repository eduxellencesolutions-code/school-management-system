import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, fmtNum } from '@/components/personal/ui'
import { REPEAT_RULES } from '@/lib/personal/presets'
import { setPolicyAction } from '../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function GpaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsGpaPage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.rpc('personal_student_summary')
  const sm = (data ?? {}) as Record<string, any>
  const sems = (sm.semesters ?? []) as any[]
  const tot = sm.totals ?? {}
  const cars = (sm.carryovers ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('gpaAndCgpa')}</h1><p className="page-subtitle">{tx('calculatedFromTheCoursesYou')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {sm.gpa_applicable === false && <p className="rounded border border-surface-200 bg-surface-50 p-3 text-sm text-ink-muted">{tx('yourProgrammeIsResearchOnly')} <Link href="/my-academics/research" className="text-brand-600 hover:underline">{tx('research')}</Link>.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card p-4"><p className="text-xs text-ink-faint">CGPA</p><p className="text-3xl font-semibold text-ink">{tot.cgpa != null ? fmtNum(tot.cgpa) : '-'}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">{tx('creditsCounted')}</p><p className="text-2xl font-semibold text-ink">{fmtNum(tot.credits_counted ?? 0, 1)}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">{tx('creditsEarned')}</p><p className="text-2xl font-semibold text-ink">{fmtNum(tot.credits_earned ?? 0, 1)}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">{tx('repeatAttempts')}</p><p className="text-2xl font-semibold text-ink">{tot.repeat_attempts ?? 0}</p></div>
      </div>
      {sm.mixed_scales && <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{tx('someOfYourSemestersUse')} <Link href="/my-academics/semesters" className="underline">{tx('semesters')}</Link>.</p>}
      <Section title={tx('bySemester')}>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="py-2">{tx('semester')}</th><th>{tx('credits')}</th><th>GPA</th><th>{tx('cgpaToDate')}</th></tr></thead>
          <tbody>
            {sems.map(s => (
              <tr key={s.term.id} className="border-b border-surface-50"><td className="py-1.5"><Link href={`/my-academics/semesters/${s.term.id}`} className="hover:underline">{s.term.session} {s.term.name}</Link></td><td>{s.credits != null ? fmtNum(s.credits, 1) : '-'}</td><td>{s.gpa != null ? fmtNum(s.gpa) : '-'}</td><td>{s.cgpa_to_date != null ? fmtNum(s.cgpa_to_date) : '-'}</td></tr>
            ))}
            {sems.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-ink-faint">{tx('addASemesterToSee')}</td></tr>}
          </tbody>
        </table>
      </Section>
      <Section title={tx('carryovers')} hint="Courses you failed and have not yet passed.">
        {cars.length === 0 ? <p className="text-sm text-ink-faint">{tx('noneWellDone')}</p> : (
          <ul className="text-sm flex flex-col gap-1">{cars.map(x => <li key={x.code}>{x.code}{x.title ? `: ${x.title}` : ''} <span className="text-xs text-ink-faint">({x.attempts} {tx('attempt')}{x.attempts > 1 ? 's' : ''})</span></li>)}</ul>
        )}
      </Section>
      <Section title={tx('howRepeatedCoursesCount')} hint="Pick the rule your institution uses. Your CGPA and carryovers update straight away.">
        <form action={setPolicyAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value="/my-academics/gpa" />
          {REPEAT_RULES.map(r => (
            <label key={r.value} className="flex items-start gap-2 text-sm"><input type="radio" name="rule" value={r.value} defaultChecked={sm.attempt_rule === r.value} className="mt-1" /><span><strong>{r.title}.</strong> <span className="text-ink-muted">{r.text}</span></span></label>
          ))}
          <div><button type="submit" className="btn-secondary btn-sm btn">{tx('saveRule')}</button></div>
        </form>
      </Section>
    </div>
  )
}