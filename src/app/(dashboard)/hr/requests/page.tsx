import Link from 'next/link'
import { requireOrgUser, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, HrNav, fmt } from '@/components/hr/ui'
import { resolveRequestAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function RequestsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const { supabase } = await requireOrgUser()
  const { data, error } = await archiveRpc(supabase, 'staff_correction_inbox', { p_status: 'open' })
  const items: any[] = data ?? []
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">Correction requests</h1><p className="page-subtitle">Staff ask HR to correct their record. Approved ranks and history can only be changed by HR.</p></div>
      <HrNav current="staff" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />
      {isDenied(error) ? <NoAccess /> : (
        <div className="flex flex-col gap-3">
          {items.map((r: any) => (
            <form key={r.id} action={resolveRequestAction} className="card p-4 flex flex-col gap-2">
              <input type="hidden" name="back" value="/hr/requests" />
              <input type="hidden" name="id" value={r.id} />
              <p className="text-sm"><Link href={`/hr/staff/${r.user_id}`} className="font-medium hover:underline">{r.staff}</Link> <span className="text-xs text-ink-faint">{fmt(r.created_at)}</span></p>
              <p className="text-sm text-ink">{r.subject}</p>
              {r.details && <p className="text-xs text-ink-muted">{r.details}</p>}
              <input name="notes" placeholder="Note to the staff member" className="input input-sm" />
              <div className="flex gap-2">
                <button type="submit" name="status" value="resolved" className="btn-primary btn-sm btn">Mark resolved</button>
                <button type="submit" name="status" value="declined" className="btn-secondary btn-sm btn">Decline</button>
              </div>
            </form>
          ))}
          {items.length === 0 && <p className="text-sm text-ink-faint">No open requests.</p>}
        </div>
      )}
    </div>
  )
}