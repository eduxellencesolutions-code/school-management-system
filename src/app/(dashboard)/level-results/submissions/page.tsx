'use client'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { cellText, courseColumns, type LevelSheet } from '@/lib/level/levelSheetFiles'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>
const show = (v: any) => (v === null || v === undefined || v === '' ? '-' : String(v))
const buildSTATUS = (tx: (key: any) => string): Record<string, string> => ({ submitted: tx('awaitingReview'), accepted: tx('accepted'), returned: tx('returned') })

export default function LevelSubmissionsPage() {
  const tx = useTx('auto.dashboardLevelResultsSubmissionsPage')
  const STATUS = buildSTATUS(tx)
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
    if (action === 'return' && !reason.trim()) { toast.error(tx('aReasonIsRequiredTo')); return }
    setBusy(true)
    const { error: e } = await supabase.rpc('review_level_result_sheet', { p_id: id, p_action: action, p_reason: reason || null })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    toast.success(action === 'accept' ? tx('sheetAccepted') : tx('sheetReturnedToTheCoordinator'))
    setOpen(null); setDetail(null); void load()
  }

  const cols = detail ? courseColumns(detail.sheet) : []
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div>
        <h1 className="page-title mb-1">{tx('levelSheetSubmissions')}</h1>
        <p className="page-subtitle">{tx('consolidatedLevelResultSheetsSubmitted')}</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div>
        <select className="input input-sm" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">{tx('all')}</option><option value="submitted">{tx('awaitingReview')}</option><option value="accepted">{tx('accepted')}</option><option value="returned">{tx('returned')}</option>
        </select>
      </div>
      <div className="card divide-y divide-surface-100">
        {rows.length === 0 && <p className="p-4 text-sm text-ink-muted">{tx('nothingHereYet')}</p>}
        {rows.map(r => (
          <Fragment key={r.id}>
            <div className="p-3 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-surface-50" onClick={() => void view(r.id)}>
              <div className="text-sm">
                <p className="font-medium">{r.department} - {r.programme} {tx('level')} {r.level}</p>
                <p className="text-xs text-ink-muted">{r.session} {r.term} {tx('version')} {r.version_no} | {r.student_count} {tx('studentSSubmittedBy')} {r.submitted_by} {tx('on')} {new Date(r.submitted_at).toLocaleDateString('en-GB')}{r.complete ? '' : ' | provisional'}</p>
                {r.review_note && <p className="text-xs text-amber-700">{tx('reviewerNote')} {r.review_note}</p>}
              </div>
              <span className={'text-xs px-2 py-1 rounded-full ' + (r.status === 'accepted' ? 'bg-green-50 text-green-700' : r.status === 'returned' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700')}>{STATUS[r.status] ?? r.status}</span>
            </div>
            {open === r.id && (
              <div className="p-3 bg-surface-50">
                {!detail ? <p className="text-xs text-ink-muted">{tx('loading')}</p> : (
                  <>
                    {!r.complete && <p className="text-xs text-amber-700 mb-2">{tx('thisSheetWasSubmittedWhile')}</p>}
                    <div className="overflow-x-auto">
                      <table className="text-xs w-full">
                        <thead><tr className="text-left text-ink-muted border-b border-surface-100"><th className="px-2 py-2">{tx('student')}</th>{cols.map(c => <th key={c.key} className="px-2 py-2">{c.code || c.name}{c.unit ? ` (${c.unit})` : ''}</th>)}<th className="px-2 py-2">GPA</th><th className="px-2 py-2">CGPA</th><th className="px-2 py-2">{tx('status')}</th></tr></thead>
                        <tbody>{detail.sheet.students.map(s => (
                          <tr key={s.learner_id} className="border-b border-surface-100">
                            <td className="px-2 py-1">{s.name}<br /><span className="text-ink-faint">{s.matriculation_number ?? s.admission_number}</span></td>
                            {cols.map(c => <td key={c.key} className="px-2 py-1">{cellText(s, c)}</td>)}
                            <td className="px-2 py-1">{show(s.semester?.gpa)}{s.provisional ? '*' : ''}</td><td className="px-2 py-1">{show(s.cumulative?.cgpa)}</td><td className="px-2 py-1">{s.provisional ? tx('provisional') : tx('final')}</td>
                          </tr>))}</tbody>
                      </table>
                    </div>
                    {r.can_review && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input className="input input-sm w-72" placeholder={tx('reasonRequiredToReturn')} value={reason} onChange={e => setReason(e.target.value)} />
                        <button disabled={busy} onClick={() => void review(r.id, 'accept')} className="btn-primary btn-sm btn">{tx('accept')}</button>
                        <button disabled={busy} onClick={() => void review(r.id, 'return')} className="btn-secondary btn-sm btn">{tx('returnToCoordinator')}</button>
                      </div>)}
                  </>
                )}
              </div>)}
          </Fragment>))}
      </div>
    </div>
  )
}
