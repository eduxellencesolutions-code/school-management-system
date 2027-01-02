import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, fmtNum } from '@/components/personal/ui'
import { suggestedSession } from '@/lib/personal/presets'
import { saveTermAction } from '../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function SemestersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsSemestersPage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data: sum } = await c.rpc('personal_student_summary')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, is_default').is('archived_at', null).order('name')
  const sems = ((sum as any)?.semesters ?? []) as any[]
  const scaleList = (scales ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('semesters')}</h1><p className="page-subtitle">{tx('addEachSemesterYouHave')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title={tx('addASemester')}>
        {scaleList.length === 0 ? <p className="text-sm text-ink-muted">{tx('chooseAGradingScaleFirst')} <Link href="/my-academics/setup" className="text-brand-600 hover:underline">{tx('setupGuide')}</Link>.</p> : (
          <form action={saveTermAction} className="grid gap-2 md:grid-cols-4 items-end">
            <input type="hidden" name="back" value="/my-academics/semesters" /><input type="hidden" name="go" value="semester" />
            <input name="session" required defaultValue={suggestedSession()} placeholder="2025/2026" className="input input-sm" />
            <input name="name" required defaultValue="First semester" className="input input-sm" />
            <select name="semester_no" className="input input-sm"><option value="">{tx('no')}</option>{[1, 2, 3, 4].map(x => <option key={x} value={x}>{x}</option>)}</select>
            <input name="level" placeholder={tx('level')} className="input input-sm" />
            <select name="scale_id" className="input input-sm"><option value="">{tx('defaultScale')}</option>{scaleList.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('startDate')}</label><input name="start_date" type="date" required className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('endDate')}</label><input name="end_date" type="date" required className="input input-sm" /></div>
            <button type="submit" className="btn-primary btn-sm btn">{tx('add')}</button>
          </form>
        )}
      </Section>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="px-4 py-2">{tx('semester')}</th><th className="px-4 py-2">{tx('level')}</th><th className="px-4 py-2">{tx('courses')}</th><th className="px-4 py-2">GPA</th><th className="px-4 py-2">CGPA</th><th className="px-4 py-2">{tx('scale')}</th></tr></thead>
          <tbody>
            {sems.map(s => (
              <tr key={s.term.id} className="border-b border-surface-50">
                <td className="px-4 py-2"><Link href={`/my-academics/semesters/${s.term.id}`} className="hover:underline">{s.term.session} {s.term.name}</Link></td>
                <td className="px-4 py-2 text-xs">{s.term.level ?? '-'}</td><td className="px-4 py-2">{(s.courses as any[]).length}</td>
                <td className="px-4 py-2">{s.gpa != null ? fmtNum(s.gpa) : '-'}</td><td className="px-4 py-2">{s.cgpa_to_date != null ? fmtNum(s.cgpa_to_date) : '-'}</td>
                <td className="px-4 py-2 text-xs">{s.term.scale?.name ?? '-'}</td>
              </tr>
            ))}
            {sems.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-ink-faint">{tx('noSemestersYet')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
