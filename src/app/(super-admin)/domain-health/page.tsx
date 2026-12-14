import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getStaffAccess } from '@/lib/auth/getStaffAccess'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'

const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
const TONE: Record<string, string> = {
  healthy: 'bg-green-50 text-green-700 border-green-200',
  warning: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  failing: 'bg-red-50 text-red-700 border-red-200',
}

export default async function DomainHealthPage() {
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const access = await getStaffAccess(supabase, user.id)
  if (!access.isSuperAdmin) redirect('/welcome')
  const { data, error } = await supabase.rpc('admin_domain_health')
  if (error) return <p className="text-sm text-red-700">You do not have access to this view.</p>

  const rows: any[] = data ?? []
  const failing = rows.filter((r) => r.r_status === 'failing').length
  const warning = rows.filter((r) => r.r_status === 'warning').length

  return (
    <div className="max-w-6xl">
      <h1 className="page-title mb-1">Domain health</h1>
      <p className="page-subtitle mb-6">
        Checked daily: DNS, certificate and site response for each active custom domain.
        {` ${failing} failing, ${warning} warning, ${rows.length - failing - warning} healthy.`}
      </p>

      <div className="card">
        <div className="p-4 overflow-x-auto">
          {rows.length === 0 ? (
            <p className="text-sm text-ink-faint">No custom domains are being monitored yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-faint border-b border-surface-200">
                  <th className="py-2">Status</th><th className="py-2">Domain</th><th className="py-2">School</th>
                  <th className="py-2">Detail</th><th className="py-2">Certificate expires</th><th className="py-2">Last checked</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.r_domain_id} className="border-b border-surface-100">
                    <td className="py-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${TONE[r.r_status] ?? ''}`}>{r.r_status}</span>
                    </td>
                    <td className="py-2 font-mono text-xs">{r.r_hostname}</td>
                    <td className="py-2">{r.r_org_name}</td>
                    <td className="py-2 text-xs">
                      {r.r_message}
                      {r.r_status === 'failing' && r.r_first_failed_at ? ` (since ${when(r.r_first_failed_at)})` : ''}
                    </td>
                    <td className="py-2 text-xs">{when(r.r_tls_expires_at)}</td>
                    <td className="py-2 text-xs">{when(r.r_checked_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
