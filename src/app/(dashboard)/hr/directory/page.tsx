import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { requireOrgUser, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Pill, HrNav, label, fmt, statusTone } from '@/components/hr/ui'

export const dynamic = 'force-dynamic'

export default async function DirectoryAdminPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const t = await getTranslations('hr')
  const q = pick(sp, 'q').trim()
  const { supabase } = await requireOrgUser()
  const { data, error } = await archiveRpc(supabase, 'directory_admin_list', { p_search: q || null })
  const rows: any[] = data ?? []
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{t('directory.title')}</h1>
          <p className="page-subtitle">{t('directory.subtitle')}</p>
        </div>
        <Link href="/hr/directory/preview" className="btn-secondary btn-sm btn">{t('directory.previewAsStudent')}</Link>
      </div>
      <HrNav current="directory" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />
      {isDenied(error) ? <NoAccess /> : (
        <>
          <form method="get" className="flex gap-2">
            <input name="q" defaultValue={q} placeholder={t('directory.searchPlaceholder')} className="input input-sm max-w-xs" />
            <button type="submit" className="btn-secondary btn-sm btn">{t('common.search')}</button>
          </form>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-muted border-b border-surface-100">
                  <th className="px-4 py-2">{t('directory.colStaff')}</th>
                  <th className="px-4 py-2">{t('directory.colRankDesignation')}</th>
                  <th className="px-4 py-2">{t('directory.colListing')}</th>
                  <th className="px-4 py-2">{t('directory.colShownTo')}</th>
                  <th className="px-4 py-2">{t('directory.colPublished')}</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r: any) => (
                  <tr key={r.user_id} className="border-b border-surface-50">
                    <td className="px-4 py-2">
                      {r.name}
                      {r.left_institution ? <span className="block text-[10px] text-red-700">{t('directory.leftInstitution')}</span> : null}
                    </td>
                    <td className="px-4 py-2 text-xs">{[r.state?.grade, r.state?.designation].filter(Boolean).join(' / ') || '-'}</td>
                    <td className="px-4 py-2">
                      {r.listing ? (
                        <>
                          <Pill tone={statusTone(r.listing.status)}>{label(r.listing.status)}</Pill>
                          {r.listing.draft_fields ? <span className="ml-1 text-[10px] text-amber-700">{t('directory.changesPending')}</span> : null}
                        </>
                      ) : <span className="text-xs text-ink-faint">{t('directory.noListing')}</span>}
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {r.listing
                        ? `${label(r.listing.audience)}${r.listing.profile_level === 'name_designation' ? `, ${t('directory.nameDesignationOnly')}` : ''}`
                        : '-'}
                    </td>
                    <td className="px-4 py-2 text-xs">{r.listing?.published_at ? fmt(r.listing.published_at) : '-'}</td>
                    <td className="px-4 py-2 text-right">
                      <Link href={`/hr/directory/${r.user_id}`} className="text-brand-600 hover:underline">
                        {r.listing ? t('directory.edit') : t('directory.createListing')}
                      </Link>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-ink-faint">{t('common.noResults')}</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}