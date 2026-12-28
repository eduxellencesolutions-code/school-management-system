'use client'
import { Fragment, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { STAGE_LABEL, cellText, courseColumns, downloadLevelPdf, downloadLevelXlsx, type LevelSheet } from '@/lib/level/levelSheetFiles'
import LevelReportButtons from '@/components/level/LevelReportButtons'

const show = (v: any) => (v === null || v === undefined || v === '' ? '-' : String(v))

export default function LevelResultsPage() {
  const supabase = useMemo(() => createClient() as any, [])
  const [scopes, setScopes] = useState<any[]>([])
  const [terms, setTerms] = useState<any[]>([])
  const [scopeIdx, setScopeIdx] = useState('')
  const [progId, setProgId] = useState('')
  const [termId, setTermId] = useState('')
  const [sheet, setSheet] = useState<LevelSheet | null>(null)
  const [paid, setPaid] = useState(true)
  const [totalStudents, setTotalStudents] = useState(0)
  const [billInfo, setBillInfo] = useState<any>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [missingOnly, setMissingOnly] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      const { data, error: e } = await supabase.rpc('get_level_filters')
      if (e) setError(e.message); else { setScopes(data?.scopes ?? []); setTerms(data?.terms ?? []) }
      setLoaded(true)
    })()
  }, [supabase])

  const scope = scopeIdx === '' ? null : scopes[Number(scopeIdx)]
  async function load() {
    if (!scope || !termId) { toast.error('Choose the level and the semester.'); return }
    setBusy(true); setSheet(null); setOpen(null)
    const { data, error: e } = await supabase.rpc('get_level_consolidated', { p_department_id: scope.department_id, p_programme_id: progId || null, p_level: scope.level, p_term_id: termId })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    const fullSheet = data as LevelSheet
    let unlocked = true
    try {
      const { data: auth } = await supabase.auth.getUser()
      const { data: me } = await supabase.from('users').select('organization_id').eq('id', auth?.user?.id ?? '').maybeSingle()
      if (me?.organization_id) {
        const { data: ent } = await supabase.rpc('get_tertiary_entitlement', { p_org_id: me.organization_id })
        if (ent && ent.entitled === false) {
          unlocked = false
          const { data: bn } = await supabase.rpc('get_tertiary_billing_notice', { p_org_id: me.organization_id })
          setBillInfo(bn ?? null)
        }
      }
    } catch { /* keep the sheet available if the check cannot run */ }
    setPaid(unlocked)
    setTotalStudents(fullSheet.students.length)
    setSheet(unlocked ? fullSheet : { ...fullSheet, students: fullSheet.students.slice(0, 10) })
  }

  const cols = sheet ? courseColumns(sheet) : []
  const rows = sheet ? sheet.students.filter(s => !missingOnly || s.provisional || (s.outstanding ?? []).length > 0) : []
  return (
    <div className="flex flex-col gap-5 max-w-full">
      <div>
        <h1 className="page-title mb-1">Level results</h1>
        <p className="page-subtitle">Approved and published results for the level you coordinate, with semester GPA and CGPA from the institution&apos;s grading and repeat rules. This sheet is not an official transcript.</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {loaded && scopes.length === 0 && !error && <div className="card p-4 text-sm text-ink-muted">You have not been assigned a level yet. Ask your institution administrator to assign you under Level coordinators.</div>}
      {scopes.length > 0 && (
        <div className="card p-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-ink-muted">Department and level
            <select className="input input-sm" value={scopeIdx} onChange={e => { setScopeIdx(e.target.value); setProgId('') }}>
              <option value="">Choose</option>
              {scopes.map((s, i) => <option key={i} value={i}>{s.department} - Level {s.level}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-muted">Programme
            <select className="input input-sm" value={progId} onChange={e => setProgId(e.target.value)} disabled={!scope}>
              <option value="">All programmes you coordinate</option>
              {(scope?.programmes ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-muted">Semester
            <select className="input input-sm" value={termId} onChange={e => setTermId(e.target.value)}>
              <option value="">Choose</option>
              {terms.map(t => <option key={t.id} value={t.id}>{t.session} - {t.name}</option>)}
            </select>
          </label>
          <button onClick={load} disabled={busy} className="btn-primary btn-sm btn">{busy ? 'Loading...' : 'Show results'}</button>
        </div>
      )}

      {sheet && (
        <>
          <div className="card p-4 flex flex-col gap-2">
            {!paid && totalStudents > sheet.students.length && (
              <div className="rounded border border-brand-200 bg-brand-50 px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
                <span>Preview: showing the first {sheet.students.length} of {totalStudents} students. {billInfo ? (billInfo.is_custom ? `Your institution has ${Number(billInfo.billable_count).toLocaleString()} billable students, which needs custom pricing. Contact support.` : `Your institution has ${Number(billInfo.billable_count).toLocaleString()} billable students, which places you on ${billInfo.tier_name} (${billInfo.currency} ${Number(billInfo.price_per_student_per_term).toLocaleString()} per student per term).`) : ''} Pay to view and export the whole level.</span>
                <a href="/settings/billing/wizard" className="btn-primary btn btn-sm">See plan and pay</a>
              </div>
            )}
            <p className="text-sm font-medium">{String(sheet.meta.label)}</p>
            <p className="text-xs text-ink-muted">{sheet.meta.department} | {sheet.meta.programme} | Level {sheet.meta.level} | {sheet.meta.session} {sheet.meta.term} | {sheet.meta.student_count} student(s), {sheet.meta.provisional_count} provisional</p>
            {!sheet.meta.complete && <p className="text-xs text-amber-700">Some results are not yet approved and published. GPA values for those students are provisional and are not final.</p>}
            {sheet.meta.truncated && <p className="text-xs text-amber-700">Only the first students are shown. Choose a single programme to see the rest.</p>}
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => void downloadLevelXlsx(sheet)} className="btn-secondary btn-sm btn">Download Excel</button>
              <button onClick={() => void downloadLevelPdf(sheet).catch(() => toast.error('The PDF could not be built.'))} className="btn-secondary btn-sm btn">Download PDF</button>
              <button onClick={async () => { if (!scope) return; if (!sheet.meta.complete && !window.confirm('Some results are not yet approved and published. Submit this provisional sheet for review anyway?')) return; const { error: e } = await supabase.rpc('submit_level_result_sheet', { p_department_id: scope.department_id, p_programme_id: progId || null, p_level: scope.level, p_term_id: termId }); if (e) toast.error(e.message); else toast.success('Submitted for review. Track it under Level sheet submissions.') }} className="btn-primary btn-sm btn">Submit for review</button>
              <LevelReportButtons sheet={sheet} />
              <label className="text-xs text-ink-muted flex items-center gap-1"><input type="checkbox" checked={missingOnly} onChange={e => setMissingOnly(e.target.checked)} /> Only students with missing, provisional or outstanding results</label>
            </div>
          </div>
          <div className="card overflow-x-auto">
            <table className="text-xs w-full">
              <thead><tr className="text-left text-ink-muted border-b border-surface-100">
                <th className="px-2 py-2">Student</th>
                {cols.map(c => <th key={c.key} className="px-2 py-2" title={c.name}>{c.code || c.name}{c.unit ? ` (${c.unit})` : ''}</th>)}
                <th className="px-2 py-2">Sem GPA</th><th className="px-2 py-2">Cr. attempted</th><th className="px-2 py-2">Cr. earned</th><th className="px-2 py-2">CGPA to date</th><th className="px-2 py-2">Overall CGPA</th><th className="px-2 py-2">Status</th>
              </tr></thead>
              <tbody>
                {rows.map(s => (
                  <Fragment key={s.learner_id}>
                    <tr className="border-b border-surface-50 cursor-pointer hover:bg-surface-50" onClick={() => setOpen(open === s.learner_id ? null : s.learner_id)}>
                      <td className="px-2 py-2"><span className="font-medium">{s.name}</span><br /><span className="text-ink-faint">{s.matriculation_number ?? s.admission_number ?? ''}</span></td>
                      {cols.map(c => <td key={c.key} className={'px-2 py-2 ' + (cellText(s, c) === 'Pending' ? 'text-amber-700' : '')}>{cellText(s, c)}</td>)}
                      <td className="px-2 py-2">{show(s.semester?.gpa)}{s.provisional ? '*' : ''}</td><td className="px-2 py-2">{show(s.semester?.credits_attempted)}</td><td className="px-2 py-2">{show(s.semester?.credits_earned)}</td>
                      <td className="px-2 py-2">{show(s.semester?.cgpa_to_date)}</td><td className="px-2 py-2">{show(s.cumulative?.cgpa)}</td>
                      <td className="px-2 py-2">{s.provisional ? <span className="text-amber-700">Provisional</span> : 'Final'}</td>
                    </tr>
                    {open === s.learner_id && (
                      <tr className="bg-surface-50"><td colSpan={cols.length + 7} className="px-3 py-3">
                        <p className="font-medium mb-1">{s.name} - {s.programme} - Level {s.level} {s.academic_status ? `- ${s.academic_status}` : ''}</p>
                        <table className="text-xs mb-2"><thead><tr className="text-left text-ink-muted"><th className="pr-4">Course</th><th className="pr-4">Units</th><th className="pr-4">Score</th><th className="pr-4">Grade</th><th className="pr-4">Grade point</th><th>Note</th></tr></thead>
                          <tbody>
                            {(s.courses ?? []).map((c: any, i: number) => <tr key={i}><td className="pr-4">{c.code} {c.name}</td><td className="pr-4">{show(c.credit_unit)}</td><td className="pr-4">{show(c.total_score)}</td><td className="pr-4">{show(c.grade_letter)}</td><td className="pr-4">{show(c.grade_point)}</td><td>{c.is_repeat ? `Repeat, attempt ${c.attempt_number}` : ''}</td></tr>)}
                            {(s.unapproved ?? []).map((c: any, i: number) => <tr key={'u' + i} className="text-amber-700"><td className="pr-4">{c.code} {c.name}</td><td className="pr-4">{show(c.credit_unit)}</td><td colSpan={4}>Not final: {STAGE_LABEL[c.stage] ?? c.stage}</td></tr>)}
                          </tbody></table>
                        {(s.outstanding ?? []).length > 0 && <p className="text-xs text-red-700">Outstanding: {(s.outstanding as any[]).map(o => o.code ?? o.name).join(', ')}</p>}
                        <p className="text-xs text-ink-muted">Repeat attempts on record: {show(s.cumulative?.repeat_attempts)}</p>
                      </td></tr>
                    )}
                  </Fragment>
                ))}
                {rows.length === 0 && <tr><td colSpan={cols.length + 7} className="px-3 py-6 text-center text-ink-faint">No students match.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
