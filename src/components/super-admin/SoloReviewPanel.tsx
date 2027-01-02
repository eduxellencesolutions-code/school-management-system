'use client'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

const PLAN_LABEL: Record<string, string> = {
  solo_teacher_pro: 'Teacher plan',
  solo_lecturer_term: 'Lecturer term',
  solo_seats: 'Extra seats',
}

export default function SoloReviewPanel() {
  const supabase = createClient()
  const [rows, setRows] = useState<any[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_payment_review_queue')
    if (error) toast.error(error.message); else setRows((data as any[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])
  async function resolve(id: string, decision: 'apply' | 'reject') {
    const evidence = window.prompt('Evidence reference (gateway dashboard transaction ID or screenshot link):'); if (!evidence?.trim()) return
    const note = window.prompt(`Note for "${decision}":`); if (!note?.trim()) return
    setBusy(id)
    const { data, error } = await supabase.rpc('resolve_payment_review', { p_payment_id: id, p_decision: decision, p_evidence_ref: evidence, p_note: note })
    setBusy(null)
    if (error) toast.error(error.message); else { toast.success((data as any)?.next_step ?? 'Recorded'); load() }
  }
  return (
    <div className="card divide-y divide-surface-100">
      {rows.length === 0 && <p className="p-4 text-sm text-ink-muted">No solo payments awaiting review.</p>}
      {rows.map(r => (
        <div key={r.id} className="p-3 text-sm flex flex-col gap-1">
          <p className="font-medium">
            {r.name} ({r.email}) - {PLAN_LABEL[r.plan] ?? r.plan} - {r.currency} {r.amount}
            {r.plan === 'solo_teacher_pro' && r.billing_cycle ? ` - ${r.billing_cycle}` : ''}
            {r.plan === 'solo_seats' && r.seats ? ` - ${r.seats} seat(s)` : ''}
          </p>
          {r.plan !== 'solo_teacher_pro' && <p className="text-xs text-ink-muted">Term: {r.term_name ?? r.personal_period_key ?? 'unknown'}</p>}
          <p className="text-xs text-ink-muted">Reason: {r.review_reason} - declared country {r.billing_country ?? 'none'} - card country {r.payer_country ?? 'not available'} ({r.country_check}) - {r.provider} {r.reference}</p>
          <div className="flex gap-2">
            <button disabled={busy === r.id} onClick={() => resolve(r.id, 'apply')} className="btn-secondary btn-sm btn">Apply after checking</button>
            <button disabled={busy === r.id} onClick={() => resolve(r.id, 'reject')} className="btn-secondary btn-sm btn">Reject (refund in the gateway)</button>
          </div>
        </div>))}
    </div>
  )
}
