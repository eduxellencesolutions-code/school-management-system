import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'

const ALLOWED = ['admin', 'school_admin', 'principal', 'proprietor']
const LABEL: Record<string, string> = {
  submitted: 'Awaiting payment',
  returned: 'Returned to teacher',
  paid: 'Paid',
  generated: 'Generated',
  cancelled: 'Cancelled',
}

export default async function ResultRequestsPage() {
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: me } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!me?.organization_id || !ALLOWED.includes(String(me.role))) redirect('/dashboard')

  const { data: rows } = await supabase
    .from('result_generation_requests')
    .select('id, group_id, term_id, submitted_by, active_student_count, status, submitted_at')
    .eq('organization_id', me.organization_id)
    .order('submitted_at', { ascending: false })
  const list = (rows ?? []) as any[]

  const groupIds = Array.from(new Set(list.map((r) => r.group_id)))
  const userIds = Array.from(new Set(list.map((r) => r.submitted_by).filter(Boolean)))
  const termIds = Array.from(new Set(list.map((r) => r.term_id).filter(Boolean)))
  const [{ data: groups }, { data: users }, { data: terms }] = await Promise.all([
    groupIds.length ? supabase.from('groups').select('id, name').in('id', groupIds) : Promise.resolve({ data: [] }),
    userIds.length ? supabase.from('users').select('id, name').in('id', userIds) : Promise.resolve({ data: [] }),
    termIds.length ? supabase.from('terms').select('id, name').in('id', termIds) : Promise.resolve({ data: [] }),
  ])
  const gName = new Map<string, string>((groups ?? []).map((g: any) => [g.id, g.name]))
  const uName = new Map<string, string>((users ?? []).map((u: any) => [u.id, u.name]))
  const tName = new Map<string, string>((terms ?? []).map((t: any) => [t.id, t.name]))

  const waiting = list.filter((r) => r.status === 'submitted' || r.status === 'returned')
  const waitingStudents = waiting.reduce((n, r) => n + Number(r.active_student_count ?? 0), 0)

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Results ready for generation</h1>
          <p className="page-subtitle">Classes whose teachers have submitted them. Teachers are never asked to pay.</p>
        </div>
        <Link href="/settings/billing/upgrade" className="btn-primary btn">Pay for result generation</Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card"><div className="stat-value">{list.length}</div><div className="stat-label">Classes submitted</div></div>
        <div className="stat-card border-amber-200"><div className="stat-value text-amber-600">{waiting.length}</div><div className="stat-label">Awaiting payment</div></div>
        <div className="stat-card"><div className="stat-value">{waitingStudents}</div><div className="stat-label">Active students waiting</div></div>
        <div className="stat-card border-green-200"><div className="stat-value text-green-600">{list.filter((r) => r.status === 'paid' || r.status === 'generated').length}</div><div className="stat-label">Paid or generated</div></div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-muted border-b border-surface-200">
              <th className="p-3">Class</th><th className="p-3">Class teacher</th><th className="p-3">Term</th>
              <th className="p-3">Active students</th><th className="p-3">Submitted</th><th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-ink-faint">No class has been submitted yet.</td></tr>}
            {list.map((r) => (
              <tr key={r.id} className="border-b border-surface-100">
                <td className="p-3 font-medium">{gName.get(r.group_id) ?? 'Class'}</td>
                <td className="p-3">{uName.get(r.submitted_by) ?? ''}</td>
                <td className="p-3">{tName.get(r.term_id) ?? ''}</td>
                <td className="p-3">{r.active_student_count}</td>
                <td className="p-3 whitespace-nowrap text-xs">{new Date(r.submitted_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td className="p-3">{LABEL[r.status] ?? r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-muted">Payment is currently made once for the whole school. Paying class by class is not available yet.</p>
    </div>
  )
}