import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import SheetFill from '@/components/personal/SheetFill'
import { addStudentAction, importStudentsAction, setStudentStatusAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const q = pickParam(sp, 'q').trim().toLowerCase()
  const { data } = await c.from('personal_students').select('id, matric_no, full_name, programme, level, email, status').order('full_name')
  const all = (data ?? []) as any[]
  const rows = q ? all.filter(s => `${s.matric_no} ${s.full_name}`.toLowerCase().includes(q)) : all
  const B = '/solo-lecturer/students'
  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div><h1 className="page-title">Students</h1><p className="page-subtitle">Your roster. Students are identified by matriculation number, so importing again updates rather than duplicates.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title="Add a student">
        <form action={addStudentAction} className="grid gap-2 md:grid-cols-6 items-end">
          <input type="hidden" name="back" value={B} />
          <input name="matric" required placeholder="Matric number" className="input input-sm" />
          <input name="name" required placeholder="Full name" className="input input-sm md:col-span-2" />
          <input name="programme" placeholder="Programme" className="input input-sm" />
          <input name="level" placeholder="Level" className="input input-sm" />
          <button type="submit" className="btn-primary btn-sm btn">Add</button>
        </form>
      </Section>
      <Section title="Import from a spreadsheet" hint="Choose an Excel (.xlsx) or CSV file, or paste rows. The rows appear in the box below so you can check them first. First line must name the columns: matric number, name (or surname and first name), programme, level, email.">
        <form action={importStudentsAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value={B} />
          <SheetFill />
          <textarea name="text" rows={4} placeholder={'matric,name,programme,level\nU2026/001,Ada Okafor,BSc Mathematics,100'} className="input font-mono text-xs" />
          <div><button type="submit" className="btn-secondary btn-sm btn">Import</button></div>
        </form>
      </Section>
      <form method="get" className="flex gap-2"><input name="q" defaultValue={q} placeholder="Search by name or matric number" className="input input-sm max-w-xs" /><button type="submit" className="btn-secondary btn-sm btn">Search</button></form>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="px-4 py-2">Matric</th><th className="px-4 py-2">Name</th><th className="px-4 py-2">Programme</th><th className="px-4 py-2">Level</th><th className="px-4 py-2">Status</th><th className="px-4 py-2"></th></tr></thead>
          <tbody>
            {rows.map(s => (
              <tr key={s.id} className="border-b border-surface-50">
                <td className="px-4 py-2">{s.matric_no}</td><td className="px-4 py-2">{s.full_name}</td><td className="px-4 py-2 text-xs">{s.programme ?? '-'}</td><td className="px-4 py-2 text-xs">{s.level ?? '-'}</td>
                <td className="px-4 py-2"><Pill tone={s.status === 'active' ? 'green' : 'gray'}>{s.status}</Pill></td>
                <td className="px-4 py-2 text-right">
                  <form action={setStudentStatusAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={s.status === 'active' ? 'false' : 'true'} />
                    <button type="submit" className="text-xs text-brand-600 hover:underline">{s.status === 'active' ? 'Deactivate' : 'Reactivate'}</button></form>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-ink-faint">No students yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}