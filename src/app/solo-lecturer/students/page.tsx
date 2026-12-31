import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import SheetFill from '@/components/personal/SheetFill'
import TemplateLink from '@/components/personal/TemplateLink'
import { addStudentAction, importStudentsAction, setStudentStatusAction } from '../actions'
import { graduateStudentsAction, reactivateGraduateAction } from './graduation-actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.soloLecturerStudentsPage')
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const q = pickParam(sp, 'q').trim().toLowerCase()
  const view = pickParam(sp, 'view') === 'graduated' ? 'graduated' : 'current'
  const { data } = await c.from('personal_students').select('id, matric_no, full_name, programme, level, email, status, graduated_on, graduation_reason').order('full_name')
  const all = (data ?? []) as any[]
  const inView = all.filter(s => (view === 'graduated' ? s.status === 'graduated' : s.status !== 'graduated'))
  const rows = q ? inView.filter(s => `${s.matric_no} ${s.full_name}`.toLowerCase().includes(q)) : inView
  const gradCount = all.filter(s => s.status === 'graduated').length
  const B = '/solo-lecturer/students'
  const tab = (on: boolean) => 'px-3 py-1 rounded text-sm ' + (on ? 'bg-brand-600 text-white' : 'text-ink-muted hover:text-ink')
  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div><h1 className="page-title">{tx('students')}</h1><p className="page-subtitle">{tx('yourRosterStudentsAreIdentified')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <div className="flex gap-2">
        <Link href={B} className={tab(view === 'current')}>{tx('currentStudents')}</Link>
        <Link href={B + '?view=graduated'} className={tab(view === 'graduated')}>{tx('graduated')}{gradCount})</Link>
      </div>
      {view === 'current' && (<>
      <Section title={tx('addAStudent')}>
        <form action={addStudentAction} className="grid gap-2 md:grid-cols-6 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="matric" required placeholder={tx('matricNumber')} className="input input-sm" />
          <input name="name" required placeholder={tx('fullName')} className="input input-sm md:col-span-2" />
          <input name="programme" placeholder={tx('programme')} className="input input-sm" />
          <input name="level" placeholder={tx('level')} className="input input-sm" />
          <button type="submit" className="btn-primary btn-sm btn">{tx('add')}</button>
        </form>
      </Section>
      <Section title={tx('importFromASpreadsheet')} hint="Choose an Excel (.xlsx) or CSV file, or paste rows. The rows appear in the box below so you can check them first. First line must name the columns: matric number, name (or surname and first name), programme, level, email.">
        <TemplateLink fileName="students_template.csv" headers={['matric_no', 'name', 'programme', 'level', 'email']} />
        <form action={importStudentsAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value={B} />
          <SheetFill />
          <textarea name="text" rows={4} placeholder={'matric,name,programme,level\nU2026/001,Ada Okafor,BSc Mathematics,100'} className="input font-mono text-xs" />
          <div><button type="submit" className="btn-secondary btn-sm btn">{tx('import')}</button></div>
        </form>
      </Section>
      <form id="grad-bulk" action={graduateStudentsAction} className="card p-4 flex flex-wrap items-end gap-2">
        <input type="hidden" name="back" value={B} />
        <span className="text-sm text-ink">{tx('graduateTheStudentsTickedBelow')}</span>
        <input name="effective" type="date" className="input input-sm" />
        <input name="reason" placeholder={tx('noteOptional')} className="input input-sm max-w-xs" />
        <button type="submit" className="btn-primary btn-sm btn">{tx('graduateSelected')}</button>
      </form>
      </>)}
      <form method="get" className="flex gap-2"><input type="hidden" name="view" value={view} /><input name="q" defaultValue={q} placeholder={tx('searchByNameOrMatric')} className="input input-sm max-w-xs" /><button type="submit" className="btn-secondary btn-sm btn">{tx('search')}</button></form>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="px-4 py-2"></th><th className="px-4 py-2">{tx('matric')}</th><th className="px-4 py-2">{tx('name')}</th><th className="px-4 py-2">{tx('programme')}</th><th className="px-4 py-2">{tx('level')}</th><th className="px-4 py-2">{tx('status')}</th><th className="px-4 py-2"></th></tr></thead>
          <tbody>
            {rows.map(s => (
              <tr key={s.id} className="border-b border-surface-50">
                <td className="px-4 py-2">{s.status === 'active' && <input type="checkbox" name="ids" value={s.id} form="grad-bulk" aria-label={'Select ' + s.full_name} />}</td>
                <td className="px-4 py-2">{s.matric_no}</td><td className="px-4 py-2">{s.full_name}</td><td className="px-4 py-2 text-xs">{s.programme ?? '-'}</td><td className="px-4 py-2 text-xs">{s.level ?? '-'}</td>
                <td className="px-4 py-2"><Pill tone={s.status === 'active' ? 'green' : 'gray'}>{s.status}</Pill>{s.status === 'graduated' && s.graduated_on ? <span className="ml-2 text-xs text-ink-faint">{s.graduated_on}</span> : null}</td>
                <td className="px-4 py-2 text-right">
                  {s.status === 'graduated' ? (
                    <form action={reactivateGraduateAction} className="flex items-center justify-end gap-1">
                      <input type="hidden" name="back" value={B + '?view=graduated'} /><input type="hidden" name="id" value={s.id} />
                      <input name="reason" required placeholder={tx('reason')} className="input input-sm max-w-[160px]" />
                      <button type="submit" className="text-xs text-brand-600 hover:underline">{tx('correctGraduation')}</button>
                    </form>
                  ) : (
                    <form action={setStudentStatusAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={s.status === 'active' ? 'false' : 'true'} />
                      <button type="submit" className="text-xs text-brand-600 hover:underline">{s.status === 'active' ? tx('deactivate') : tx('reactivate')}</button></form>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-ink-faint">{view === 'graduated' ? tx('noGraduatedStudentsYet') : tx('noStudentsYet')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}