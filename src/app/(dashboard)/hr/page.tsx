import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { requireOrgUser, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Pill, HrNav, label, fmt, statusTone } from '@/components/hr/ui'

export const dynamic = 'force-dynamic'

export default async function HrHome({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const t = await getTranslations('hr')
  const q = pick(sp, 'q').trim()
  const { supabase } = await requireOrgUser()
  const { data, error } = await archiveRpc(supabase, 'staff_list', { p_search: q || null })
  const { data: inbox } = await archiveRpc(supabase, 'staff_correction_inbox', { p_status: 'open' })
  const staff: any[] = data ?? []
  const requests: any[] = inbox ?? []

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div>
        <h1 className="page-title">{t('home.title')}</h1>
        <p className="page-subtitle">{t('home.subtitle')}</p>
      </div>
      <HrNav current="staff" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />

      {isDenied(error) ? (
        <NoAccess message={t('home.denied')} />
      ) : (
        <>
          {requests.length > 0 && (
            <div className="rounded border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
              {t('home.requestsBanner', { count: requests.length })}{' '}
              <Link href="/hr/requests" className="underline">{t('home.reviewThem')}</Link>.
            </div>
          )}
          <form method="get" className="flex gap-2">
            <input name="q" defaultValue={q} placeholder={t('home.searchPlaceholder')} className="input input-sm max-w-xs" />
            <button type="submit" className="btn-secondary btn-sm btn">{t('common.search')}</button>
            {q && <Link href="/hr" className="text-xs text-ink-muted self-center hover:underline">{t('common.clear')}</Link>}
          </form>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-muted border-b border-surface-100">
                  <th className="px-4 py-2">{t('home.colName')}</th>
                  <th className="px-4 py-2">{t('home.colStaffNo')}</th>
                  <th className="px-4 py-2">{t('home.colGrade')}</th>
                  <th className="px-4 py-2">{t('home.colDesignation')}</th>
                  <th className="px-4 py-2">{t('home.colDepartment')}</th>
                  <th className="px-4 py-2">{t('home.colStatus')}</th>
                  <th className="px-4 py-2">{t('home.colSince')}</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((p: any) => (
                  <tr key={p.user_id} className="border-b border-surface-50">
                    <td className="px-4 py-2"><Link href={`/hr/staff/${p.user_id}`} className="hover:underline">{p.name}</Link></td>
                    <td className="px-4 py-2 text-xs">{p.staff_number ?? '-'}</td>
                    <td className="px-4 py-2">
                      {p.grade ?? <span className="text-ink-faint">{t('home.noCareerRecord')}</span>}
                      {p.upcoming ? (
                        <span className="block text-[10px] text-blue-700">
                          {t('home.upcoming', { grade: p.upcoming.grade ?? label(p.upcoming.type), date: fmt(p.upcoming.effective_date) })}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2">{p.designation ?? '-'}</td>
                    <td className="px-4 py-2 text-xs">{[p.department, p.unit].filter(Boolean).join(' / ') || '-'}</td>
                    <td className="px-4 py-2"><Pill tone={statusTone(p.status)}>{label(p.status)}</Pill></td>
                    <td className="px-4 py-2 text-xs">{fmt(p.since)}</td>
                  </tr>
                ))}
                {staff.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-ink-faint">{t('common.noResults')}</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}