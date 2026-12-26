'use client'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { cellText, courseColumns, type LevelSheet } from '@/lib/level/levelSheetFiles'

type Row = Record<string, any>
const show = (v: any) => (v === null || v === undefined || v === '' ? '-' : String(v))
const STATUS: Record<string, string> = { submitted: 'Awaiting review', accepted: 'Accepted', returned: 'Returned' }

export default function LevelSubmissionsPage() {
  const supabase = useMemo(() => createClient() as any, [])
  const [rows, setRows] = useState<Row[]>([])
  const [filter, setFilter] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [detail, setDetail] = useState<{ sheet: LevelSheet; meta: Row } | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('list_level_result_sheets', { p_status: filter || null })
    if (e) { setError(e.message); return }
    setError(null); setRows((data ?? []) as Row[])
  }, [supabase, filter])
  useEffect(() => { void load() }, [load])

  async function view(id: string) {
    if (open === id) { setOpen(null); setDetail(null); return }
    setOpen(id); setDetail(null); setReason('')
    const { data, error: e } = await supabase.rpc('get_level_result_sheet', { p_id: id })
    if (e) { toast.error(e.message); return }
    setDetail({ sheet: data.snapshot as LevelSheet, meta: data })
  }
  async function review(id: string, action: 'accept' | 'return') {
    if (action === 'return' && !reason.trim()) { toast.error('A reason is required to return a sheet.'); return }
    setBusy(true)
    const { error: e } = await supabase.rpc('review_level_result_sheet', { p_id: id, p_action: action, p_reason: reason || null })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    toast.success(action === 'accept' ? 'Sheet accepted' : 'Sheet returned to the coordinator')
    setOpen(null); setDetail(null); void load()
  }

  const cols = detail ? courseColumns(detail.sheet) : []
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div>
        <h1 className="page-title mb-1">Level sheet submissions</h1>
        <p className="page-subtitle">Consolidated level result sheets submitted for review. Each submission is a frozen snapshot, so later score changes never alter it.</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div>
        <select className="input input-sm" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All</option><option value="submitted">Awaiting review</option><option value="accepted">Accepted</option><option value="returned">Returned</option>
        </select>
      </div>
      <div className="card divide-y divide-surface-100">
        {rows.length === 0 && <p className="p-4 text-sm text-ink-muted">Nothing here yet.</p>}
        {rows.map(r => (
          <Fragment key={r.id}>
            <div className="p-3 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-surface-50" onClick={() => void view(r.id)}>
              <div className="text-sm">
                <p className="font-medium">{r.department} - {r.programme} - Level {r.level}</p>
                <p className="text-xs text-ink-muted">{r.session} {r.term} | version {r.version_no} | {r.student_count} student(s) | submitted by {r.submitted_by} on {new Date(r.submitted_at).toLocaleDateString('en-GB')}{r.complete ? '' : ' | provisional'}</p>
                {r.review_note && <p className="text-xs text-amber-700">Reviewer note: {r.review_note}</p>}
              </div>
              <span className={'text-xs px-2 py-1 rounded-full ' + (r.status === 'accepted' ? 'bg-green-50 text-green-700' : r.status === 'returned' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700')}>{STATUS[r.status] ?? r.status}</span>
            </div>
            {open === r.id && (
              <div className="p-3 bg-surface-50">
                {!detail ? <p className="text-xs text-ink-muted">Loading...</p> : (
                  <>
                    {!r.complete && <p className="text-xs text-amber-700 mb-2">This sheet was submitted while some results were not yet approved and published. GPA values for those students are provisional.</p>}
                    <div className="overflow-x-auto">
                      <table className="text-xs w-full">
                        <thead><tr className="text-left text-ink-muted border-b border-surface-100"><th className="px-2 py-2">Student</th>{cols.map(c => <th key={c.key} className="px-2 py-2">{c.code || c.name}{c.unit ? ` (${c.unit})` : ''}</th>)}<th className="px-2 py-2">GPA</th><th className="px-2 py-2">CGPA</th><th className="px-2 py-2">Status</th></tr></thead>
                        <tbody>{detail.sheet.students.map(s => (
                          <tr key={s.learner_id} className="border-b border-surface-100">
                            <td className="px-2 py-1">{s.name}<br /><span className="text-ink-faint">{s.matriculation_number ?? s.admission_number}</span></td>
                            {cols.map(c => <td key={c.key} className="px-2 py-1">{cellText(s, c)}</td>)}
                            <td className="px-2 py-1">{show(s.semester?.gpa)}{s.provisional ? '*' : ''}</td><td className="px-2 py-1">{show(s.cumulative?.cgpa)}</td><td className="px-2 py-1">{s.provisional ? 'Provisional' : 'Final'}</td>
                          </tr>))}</tbody>
                      </table>
                    </div>
                    {r.can_review && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input className="input input-sm w-72" placeholder="Reason (required to return)" value={reason} onChange={e => setReason(e.target.value)} />
                        <button disabled={busy} onClick={() => void review(r.id, 'accept')} className="btn-primary btn-sm btn">Accept</button>
                        <button disabled={busy} onClick={() => void review(r.id, 'return')} className="btn-secondary btn-sm btn">Return to coordinator</button>
                      </div>)}
                  </>
                )}
              </div>)}
          </Fragment>))}
      </div>
    </div>
  )
}
