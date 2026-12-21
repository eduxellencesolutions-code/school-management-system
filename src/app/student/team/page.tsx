import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { archiveRpc } from '@/lib/archive/rpc'
import DirectoryCard from '@/components/hr/DirectoryCard'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

function level(c: any): number {
  const order: Record<string, number> = { institution: 3, faculty: 2, department: 1 }
  return Math.max(0, ...((c.appointments ?? []) as any[]).map(a => order[a.level] ?? 0))
}

export default async function StudentTeamPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const one = (k: string): string => { const v = sp[k]; return (Array.isArray(v) ? v[0] : v) ?? '' }
  const q = one('q').trim()
  const kind = one('kind')
  const dept = one('department')
  const supabase = await createClient()
  const { data: learnerId } = await supabase.rpc('get_my_learner_id')
  if (!learnerId) redirect('/login?error=' + encodeURIComponent('This login is not linked to a student portal account.'))

  const { data } = await archiveRpc(supabase, 'student_directory', { p_search: q || null, p_kind: kind || null })
  const { data: course } = await archiveRpc(supabase, 'student_course_lecturers')
  let cards: any[] = data?.cards ?? []
  const departments = Array.from(new Set(cards.map((c: any) => c.department).filter(Boolean))).sort() as string[]
  if (dept) cards = cards.filter((c: any) => c.department === dept)

  const academic = cards.filter((c: any) => c.group === 'academic')
  const nonAcademic = cards.filter((c: any) => c.group === 'non_academic')
  const groups = [
    { title: 'University academic leadership', items: academic.filter((c: any) => level(c) === 3) },
    { title: 'Faculty leadership', items: academic.filter((c: any) => level(c) === 2) },
    { title: 'Departmental leadership', items: academic.filter((c: any) => level(c) === 1) },
    { title: 'Teaching and academic staff', items: academic.filter((c: any) => level(c) === 0) },
  ]
  const units = new Map<string, any[]>()
  for (const c of nonAcademic) {
    const key = c.unit ?? (level(c) === 3 ? 'University administration' : 'Other offices')
    units.set(key, [...(units.get(key) ?? []), c])
  }
  const courses: any[] = course?.courses ?? []

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">My institutional team</h1>
        <p className="text-sm text-ink-muted">The people who lead, teach and support you. {data?.my_department ? `Showing staff for ${data.my_department}${data?.my_faculty ? `, ${data.my_faculty}` : ''} and the whole institution.` : ''}</p>
      </div>

      <form method="get" className="flex flex-wrap gap-2 items-end">
        <input name="q" defaultValue={q} placeholder="Search by name, office, department or rank" className="input input-sm flex-1 min-w-[12rem]" />
        <select name="kind" defaultValue={kind} className="input input-sm"><option value="">Academic and non-academic</option><option value="academic">Academic staff</option><option value="non_academic">Non-academic staff</option></select>
        <select name="department" defaultValue={dept} className="input input-sm"><option value="">All departments</option>{departments.map(d => <option key={d} value={d}>{d}</option>)}</select>
        <button type="submit" className="btn-primary btn-sm btn">Search</button>
      </form>

      {courses.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold text-ink">My courses and lecturers</h2>
          <div className="card divide-y divide-surface-100">
            {courses.map((c: any, i: number) => (
              <div key={i} className="p-3 text-sm">
                <p className="font-medium text-ink">{c.course_code ? `${c.course_code}: ` : ''}{c.course}</p>
                {c.lecturer ? (
                  <p className="text-ink-muted">Lecturer: {c.lecturer.name}{c.lecturer.grade ? `, ${c.lecturer.grade}` : ''}{c.lecturer.department ? `, ${c.lecturer.department}` : ''}{c.lecturer.email ? ` \u00b7 ${c.lecturer.email}` : ''}</p>
                ) : (
                  <p className="text-xs text-ink-faint">{c.lecturer_assigned ? 'Lecturer details have not been published yet.' : 'No lecturer assigned yet.'}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {kind !== 'non_academic' && groups.filter(g => g.items.length > 0).map(g => (
        <section key={g.title} className="flex flex-col gap-2">
          <h2 className="font-semibold text-ink">{g.title}</h2>
          <div className="grid gap-3 sm:grid-cols-2">{g.items.map((c: any) => <DirectoryCard key={c.listing_id} c={c} />)}</div>
        </section>
      ))}

      {kind !== 'academic' && Array.from(units.entries()).map(([unit, items]) => (
        <section key={unit} className="flex flex-col gap-2">
          <h2 className="font-semibold text-ink">{unit}</h2>
          <div className="grid gap-3 sm:grid-cols-2">{items.map((c: any) => <DirectoryCard key={c.listing_id} c={c} />)}</div>
        </section>
      ))}

      {cards.length === 0 && <p className="text-sm text-ink-faint">No staff are listed yet.</p>}
    </div>
  )
}