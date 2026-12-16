import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getStaffAccess } from '@/lib/auth/getStaffAccess'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'

const date = (s: string | null) => (s ? new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
const LABEL: Record<string, string> = { custom_domain: 'Custom domain', white_label: 'White-Label' }
const TONE: Record<string, string> = {
  active: 'bg-green-50 text-green-700 border-green-200',
  grace: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  expired: 'bg-red-50 text-red-700 border-red-200',
}
const usd = (n: number) => `$${Number(n ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`

function Table({ title, rows }: { title: string; rows: any[] }) {
  return (
    <div className="card mb-5">
      <div className="card-header"><h2 className="font-semibold text-sm text-ink">{title} ({rows.length})</h2></div>
      <div className="p-4 overflow-x-auto">
        {rows.length === 0 ? (
          <p className="text-sm text-ink-faint">None.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-ink-faint border-b border-surface-200">
                <th className="py-2">School</th><th className="py-2">Add-on</th><th className="py-2">Period</th>
                <th className="py-2">Expires</th><th className="py-2">Grace ends</th><th className="py-2">Last paid</th>
                <th className="py-2">Last reminder</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.r_org_id}-${r.r_addon}`} className="border-b border-surface-100">
                  <td className="py-2 font-medium">{r.r_org_name}</td>
                  <td className="py-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${TONE[r.r_status] ?? ''}`}>{LABEL[r.r_addon] ?? r.r_addon}</span>
                  </td>
                  <td className="py-2">{r.r_period === 'annual' ? 'Annual' : 'Per term'}</td>
                  <td className="py-2">{date(r.r_expires_at)}</td>
                  <td className="py-2">{date(r.r_grace_ends_at)}</td>
                  <td className="py-2 text-xs">
                    {r.r_invoice_number ? `${r.r_invoice_number} · ${r.r_local_currency} ${Number(r.r_local_amount).toLocaleString('en-US')} (${usd(r.r_total_usd)})` : '—'}
                  </td>
                  <td className="py-2 text-xs">{r.r_reminder_stage ? `${r.r_reminder_stage} · ${r.r_reminder_status}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export default async function AddonsAdminPage() {
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const access = await getStaffAccess(supabase, user.id)
  if (!access.isSuperAdmin) redirect('/welcome')
  const [{ data: rows, error }, { data: summary }] = await Promise.all([
    supabase.rpc('admin_addons_overview'),
    supabase.rpc('admin_addons_summary'),
  ])

  if (error) {
    return <p className="text-sm text-red-700">You do not have access to this view.</p>
  }

  const all: any[] = rows ?? []
  const soon = all.filter((r) => r.r_status === 'active' && new Date(r.r_expires_at).getTime() - Date.now() <= 30 * 86400000)
  const grace = all.filter((r) => r.r_status === 'grace')
  const expired = all.filter((r) => r.r_status === 'expired')
  const active = all.filter((r) => r.r_status === 'active')
  const s = summary ?? {}

  return (
    <div className="max-w-6xl">
      <h1 className="page-title mb-1">Add-ons</h1>
      <p className="page-subtitle mb-6">Custom Domain and White-Label across all schools.</p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        {[
          ['Active', s.active ?? 0], ['In grace', s.grace ?? 0], ['Expired', s.expired ?? 0], ['Expiring in 30 days', s.expiring_30_days ?? 0],
        ].map(([label, value]) => (
          <div key={String(label)} className="card p-4">
            <p className="text-xs text-ink-faint">{label}</p>
            <p className="text-2xl font-bold text-ink mt-1">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[['Paid, last 30 days', s.paid_usd_30_days], ['Last 90 days', s.paid_usd_90_days], ['Last 365 days', s.paid_usd_365_days]].map(([label, value]) => (
          <div key={String(label)} className="card p-4">
            <p className="text-xs text-ink-faint">{label}</p>
            <p className="text-xl font-bold text-ink mt-1">{usd(Number(value ?? 0))}</p>
          </div>
        ))}
      </div>

      <Table title="Expiring within 30 days" rows={soon} />
      <Table title="In grace period" rows={grace} />
      <Table title="Expired" rows={expired} />
      <Table title="Active" rows={active} />
    </div>
  )
}
