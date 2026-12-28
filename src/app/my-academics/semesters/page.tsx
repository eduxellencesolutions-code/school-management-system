import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, fmtNum } from '@/components/personal/ui'
import { suggestedSession } from '@/lib/personal/presets'
import { saveTermAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function SemestersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data: sum } = await c.rpc('personal_student_summary')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, is_default').is('archived_at', null).order('name')
  const sems = ((sum as any)?.semesters ?? []) as any[]
  const scaleList = (scales ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">Semesters</h1><p className="page-subtitle">Add each semester you have taken or are taking. Open one to enter its courses and grades.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title="Add a semester">
        {scaleList.length === 0 ? <p className="text-sm text-ink-muted">Choose a grading scale first in the <Link href="/my-academics/setup" className="text-brand-600 hover:underline">setup guide</Link>.</p> : (
          <form action={saveTermAction} className="grid gap-2 md:grid-cols-4 items-end">
            <input type="hidden" name="back" value="/my-academics/semesters" /><input type="hidden" name="go" value="semester" />
            <input name="session" required defaultValue={suggestedSession()} placeholder="2025/2026" className="input input-sm" />
            <input name="name" required defaultValue="First semester" className="input input-sm" />
            <select name="semester_no" className="input input-sm"><option value="">No.</option>{[1, 2, 3, 4].map(x => <option key={x} value={x}>{x}</option>)}</select>
            <input name="level" placeholder="Level" className="input input-sm" />
            <select name="scale_id" className="input input-sm"><option value="">Default scale</option>{scaleList.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Start date</label><input name="start_date" type="date" required className="input input-sm" /></div>
            <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">End date</label><input name="end_date" type="date" required className="input input-sm" /></div>
            <button type="submit" className="btn-primary btn-sm btn">Add</button>
          </form>
        )}
      </Section>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="px-4 py-2">Semester</th><th className="px-4 py-2">Level</th><th className="px-4 py-2">Courses</th><th className="px-4 py-2">GPA</th><th className="px-4 py-2">CGPA</th><th className="px-4 py-2">Scale</th></tr></thead>
          <tbody>
            {sems.map(s => (
              <tr key={s.term.id} className="border-b border-surface-50">
                <td className="px-4 py-2"><Link href={`/my-academics/semesters/${s.term.id}`} className="hover:underline">{s.term.session} {s.term.name}</Link></td>
                <td className="px-4 py-2 text-xs">{s.term.level ?? '-'}</td><td className="px-4 py-2">{(s.courses as any[]).length}</td>
                <td className="px-4 py-2">{s.gpa != null ? fmtNum(s.gpa) : '-'}</td><td className="px-4 py-2">{s.cgpa_to_date != null ? fmtNum(s.cgpa_to_date) : '-'}</td>
                <td className="px-4 py-2 text-xs">{s.term.scale?.name ?? '-'}</td>
              </tr>
            ))}
            {sems.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-ink-faint">No semesters yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
