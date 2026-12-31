'use client'
import { useTranslations } from 'next-intl'
import { Fragment, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { STAGE_LABEL, cellText, courseColumns, downloadLevelPdf, downloadLevelXlsx, type LevelSheet } from '@/lib/level/levelSheetFiles'
import LevelReportButtons from '@/components/level/LevelReportButtons'

const show = (v: any) => (v === null || v === undefined || v === '' ? '-' : String(v))

export default function LevelResultsPage() {
  const t = useTranslations('levelResults')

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
    if (!scope || !termId) { toast.error(t('toastChooseBoth')); return }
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
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {loaded && scopes.length === 0 && !error && <div className="card p-4 text-sm text-ink-muted">{t('noLevelAssigned')}</div>}
      {scopes.length > 0 && (
        <div className="card p-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-ink-muted">{t('fieldDepartmentAndLevel')}<select className="input input-sm" value={scopeIdx} onChange={e => { setScopeIdx(e.target.value); setProgId('') }}>
              <option value="">{t('choose')}</option>
              {scopes.map((s, i) => <option key={i} value={i}>{t('optionDepartmentLevel', { department: s.department, level: s.level })}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-muted">{t('fieldProgramme')}<select className="input input-sm" value={progId} onChange={e => setProgId(e.target.value)} disabled={!scope}>
              <option value="">{t('allProgrammes')}</option>
              {(scope?.programmes ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-muted">{t('fieldSemester')}<select className="input input-sm" value={termId} onChange={e => setTermId(e.target.value)}>
              <option value="">{t('choose')}</option>
              {terms.map(tm => <option key={tm.id} value={tm.id}>{tm.session} - {tm.name}</option>)}
            </select>
          </label>
          <button onClick={load} disabled={busy} className="btn-primary btn-sm btn">{busy ? t('loadingShort') : t('showResults')}</button>
        </div>
      )}

      {sheet && (
        <>
          <div className="card p-4 flex flex-col gap-2">
            {!paid && totalStudents > sheet.students.length && (
              <div className="rounded border border-brand-200 bg-brand-50 px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
                <span>{t('previewBanner', {
                  shown: sheet.students.length,
                  total: totalStudents,
                  bill: billInfo
                    ? (billInfo.is_custom
                      ? t('billCustom', { count: Number(billInfo.billable_count).toLocaleString() })
                      : t('billTier', {
                          count: Number(billInfo.billable_count).toLocaleString(),
                          tier: billInfo.tier_name,
                          currency: billInfo.currency,
                          price: Number(billInfo.price_per_student_per_term).toLocaleString(),
                        }))
                    : '',
                })}</span>
                <a href="/settings/billing/wizard" className="btn-primary btn btn-sm">{t('btnSeePlanAndPay')}</a>
              </div>
            )}
            <p className="text-sm font-medium">{String(sheet.meta.label)}</p>
            <p className="text-xs text-ink-muted">{t('rowMetaLine', {
              department: sheet.meta.department,
              programme: sheet.meta.programme,
              level: sheet.meta.level,
              session: sheet.meta.session,
              term: sheet.meta.term,
              students: sheet.meta.student_count,
              provisional: sheet.meta.provisional_count,
            })}</p>
            {!sheet.meta.complete && <p className="text-xs text-amber-700">{t('warningProvisionalGpa')}</p>}
            {sheet.meta.truncated && <p className="text-xs text-amber-700">{t('warningTruncated')}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => void downloadLevelXlsx(sheet)} className="btn-secondary btn-sm btn">{t('btnDownloadExcel')}</button>
              <button onClick={() => void downloadLevelPdf(sheet).catch(() => toast.error(t('toastPdfFailed')))} className="btn-secondary btn-sm btn">{t('btnDownloadPdf')}</button>
              <button onClick={async () => { if (!scope) return; if (!sheet.meta.complete && !window.confirm(t('confirmSubmitProvisional'))) return; const { error: e } = await supabase.rpc('submit_level_result_sheet', { p_department_id: scope.department_id, p_programme_id: progId || null, p_level: scope.level, p_term_id: termId }); if (e) toast.error(e.message); else toast.success(t('toastSubmittedForReview')) }} className="btn-primary btn-sm btn">{t('btnSubmitForReview')}</button>
              <LevelReportButtons sheet={sheet} />
              <label className="text-xs text-ink-muted flex items-center gap-1"><input type="checkbox" checked={missingOnly} onChange={e => setMissingOnly(e.target.checked)} /> {t('filterMissingOnly')}</label>
            </div>
          </div>
          <div className="card overflow-x-auto">
            <table className="text-xs w-full">
              <thead><tr className="text-left text-ink-muted border-b border-surface-100">
                <th className="px-2 py-2">{t('colStudent')}</th>
                {cols.map(c => <th key={c.key} className="px-2 py-2" title={c.name}>{c.code || c.name}{c.unit ? ` (${c.unit})` : ''}</th>)}
                <th className="px-2 py-2">{t('colSemGpa')}</th><th className="px-2 py-2">{t('colCrAttempted')}</th><th className="px-2 py-2">{t('colCrEarned')}</th><th className="px-2 py-2">{t('colCgpaToDate')}</th><th className="px-2 py-2">{t('colOverallCgpa')}</th><th className="px-2 py-2">{t('colStatus')}</th>
              </tr></thead>
              <tbody>
                {rows.map(s => (
                  <Fragment key={s.learner_id}>
                    <tr className="border-b border-surface-50 cursor-pointer hover:bg-surface-50" onClick={() => setOpen(open === s.learner_id ? null : s.learner_id)}>
                      <td className="px-2 py-2"><span className="font-medium">{s.name}</span><br /><span className="text-ink-faint">{s.matriculation_number ?? s.admission_number ?? ''}</span></td>
                      {cols.map(c => <td key={c.key} className={'px-2 py-2 ' + (cellText(s, c) === 'Pending' ? 'text-amber-700' : '')}>{cellText(s, c)}</td>)}
                      <td className="px-2 py-2">{show(s.semester?.gpa)}{s.provisional ? '*' : ''}</td><td className="px-2 py-2">{show(s.semester?.credits_attempted)}</td><td className="px-2 py-2">{show(s.semester?.credits_earned)}</td>
                      <td className="px-2 py-2">{show(s.semester?.cgpa_to_date)}</td><td className="px-2 py-2">{show(s.cumulative?.cgpa)}</td>
                      <td className="px-2 py-2">{s.provisional ? <span className="text-amber-700">{t('badgeProvisional')}</span> : t('badgeFinal')}</td>
                    </tr>
                    {open === s.learner_id && (
                      <tr className="bg-surface-50"><td colSpan={cols.length + 7} className="px-3 py-3">
                        <p className="font-medium mb-1">{t('studentRowHeader', {
                          name: s.name,
                          programme: s.programme,
                          level: s.level,
                          status: s.academic_status ? `- ${s.academic_status}` : '',
                        })}</p>
                        <table className="text-xs mb-2"><thead><tr className="text-left text-ink-muted"><th className="pr-4">{t('colCourse')}</th><th className="pr-4">{t('colUnits')}</th><th className="pr-4">{t('colScore')}</th><th className="pr-4">{t('colGrade')}</th><th className="pr-4">{t('colGradePoint')}</th><th>{t('colNote')}</th></tr></thead>
                          <tbody>
                            {(s.courses ?? []).map((c: any, i: number) => <tr key={i}><td className="pr-4">{c.code} {c.name}</td><td className="pr-4">{show(c.credit_unit)}</td><td className="pr-4">{show(c.total_score)}</td><td className="pr-4">{show(c.grade_letter)}</td><td className="pr-4">{show(c.grade_point)}</td><td>{c.is_repeat ? t('repeatAttempt', { n: c.attempt_number }) : ''}</td></tr>)}
                            {(s.unapproved ?? []).map((c: any, i: number) => <tr key={'u' + i} className="text-amber-700"><td className="pr-4">{c.code} {c.name}</td><td className="pr-4">{show(c.credit_unit)}</td><td colSpan={4}>{t('notFinalLine', { stage: STAGE_LABEL[c.stage] ?? c.stage })}</td></tr>)}
                          </tbody></table>
                        {(s.outstanding ?? []).length > 0 && <p className="text-xs text-red-700">{t('outstandingLabel', { list: (s.outstanding as any[]).map(o => o.code ?? o.name).join(', ') })}</p>}
                        <p className="text-xs text-ink-muted">{t('repeatAttemptsLine', { value: show(s.cumulative?.repeat_attempts) })}</p>
                      </td></tr>
                    )}
                  </Fragment>
                ))}
                {rows.length === 0 && <tr><td colSpan={cols.length + 7} className="px-3 py-6 text-center text-ink-faint">{t('noStudentsMatch')}</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}