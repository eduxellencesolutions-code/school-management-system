import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { requireOrgUser, orgLists, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { NoAccess, HrNav } from '@/components/hr/ui'
import DirectoryCard from '@/components/hr/DirectoryCard'

export const dynamic = 'force-dynamic'

export default async function DirectoryPreviewPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const fac = pick(sp, 'faculty')
  const dep = pick(sp, 'department')
  const q = pick(sp, 'q').trim()
  const { supabase } = await requireOrgUser()
  const { data, error } = await archiveRpc(supabase, 'directory_preview', { p_faculty_id: fac || null, p_department_id: dep || null, p_search: q || null })
  const { faculties, departments } = await orgLists(supabase)
  const cards: any[] = data?.cards ?? []
  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <Link href="/hr/directory" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Directory</Link>
      <div><h1 className="page-title">Preview</h1><p className="page-subtitle">Drafts and pending listings are included here so you can check them before publishing. Students only ever see published listings.</p></div>
      <HrNav current="directory" />
      {isDenied(error) ? <NoAccess /> : (
        <>
          <form method="get" className="flex flex-wrap gap-2 items-end">
            <select name="faculty" defaultValue={fac} className="input input-sm"><option value="">All faculties</option>{faculties.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <select name="department" defaultValue={dep} className="input input-sm"><option value="">All departments</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <input name="q" defaultValue={q} placeholder="Search" className="input input-sm" />
            <button type="submit" className="btn-secondary btn-sm btn">Preview</button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2">
            {cards.map((c: any) => (
              <div key={c.listing_id}>
                {c.status !== 'published' && <p className="text-[10px] text-amber-700 mb-1">Not published yet ({String(c.status).replace('_', ' ')})</p>}
                <DirectoryCard c={c} />
              </div>
            ))}
          </div>
          {cards.length === 0 && <p className="text-sm text-ink-faint">Nothing to preview yet.</p>}
        </>
      )}
    </div>
  )
}