import Link from 'next/link'
import { requireOrgUser, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Pill, HrNav, label, fmt, statusTone } from '@/components/hr/ui'

export const dynamic = 'force-dynamic'

export default async function DirectoryAdminPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const q = pick(sp, 'q').trim()
  const { supabase } = await requireOrgUser()
  const { data, error } = await archiveRpc(supabase, 'directory_admin_list', { p_search: q || null })
  const rows: any[] = data ?? []
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div className="flex items-start justify-between gap-3">
        <div><h1 className="page-title">Personnel directory</h1><p className="page-subtitle">What students see under My institutional team. Nothing is shown until a listing is published.</p></div>
        <Link href="/hr/directory/preview" className="btn-secondary btn-sm btn">Preview as a student</Link>
      </div>
      <HrNav current="directory" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />
      {isDenied(error) ? <NoAccess /> : (
        <>
          <form method="get" className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="Search staff" className="input input-sm max-w-xs" />
            <button type="submit" className="btn-secondary btn-sm btn">Search</button>
          </form>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100">
                <th className="px-4 py-2">Staff</th><th className="px-4 py-2">Rank and designation</th><th className="px-4 py-2">Listing</th><th className="px-4 py-2">Shown to</th><th className="px-4 py-2">Published</th><th className="px-4 py-2"></th>
              </tr></thead>
              <tbody>
                {rows.map((r: any) => (
                  <tr key={r.user_id} className="border-b border-surface-50">
                    <td className="px-4 py-2">{r.name}{r.left_institution ? <span className="block text-[10px] text-red-700">Left the institution: not shown to students</span> : null}</td>
                    <td className="px-4 py-2 text-xs">{[r.state?.grade, r.state?.designation].filter(Boolean).join(' / ') || '-'}</td>
                    <td className="px-4 py-2">{r.listing ? <><Pill tone={statusTone(r.listing.status)}>{label(r.listing.status)}</Pill>{r.listing.draft_fields ? <span className="ml-1 text-[10px] text-amber-700">changes pending</span> : null}</> : <span className="text-xs text-ink-faint">No listing</span>}</td>
                    <td className="px-4 py-2 text-xs">{r.listing ? `${label(r.listing.audience)}${r.listing.profile_level === 'name_designation' ? ', name and designation only' : ''}` : '-'}</td>
                    <td className="px-4 py-2 text-xs">{r.listing?.published_at ? fmt(r.listing.published_at) : '-'}</td>
                    <td className="px-4 py-2 text-right"><Link href={`/hr/directory/${r.user_id}`} className="text-brand-600 hover:underline">{r.listing ? 'Edit' : 'Create listing'}</Link></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-ink-faint">No staff found.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}