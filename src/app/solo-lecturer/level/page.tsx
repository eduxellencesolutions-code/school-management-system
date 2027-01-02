'use client'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import Link from 'next/link'
import LevelReportButtons from '@/components/level/LevelReportButtons'
import { createClient } from '@/lib/supabase/client'
import { STAGE_LABEL, cellText, courseColumns, downloadLevelPdf, downloadLevelXlsx, type LevelSheet } from '@/lib/level/levelSheetFiles'
import {
  FIELD_LABELS, autoMap, buildRows, courseInfoFrom, downloadErrorReport, downloadTemplate, extractCatalogue, parsePasted, readWorkbook,
  downloadRegisteredTemplate, mergeCourseSheets, withExtras, type RegistryCourse,
  downloadRegistrationTemplate, parseRegistrations, downloadLevelReports, type RegRow,
  type Component, type CourseInfo, type ImportRow, type ParsedTable,
} from '@/lib/level/levelImport'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>
const show = (v: any) => (v === null || v === undefined || v === '' ? '-' : String(v))
const PRESETS: Record<string, Component[]> = {
  'CA 30 + Exam 70': [{ name: 'CA', max_score: 30, weight: 30 }, { name: 'Exam', max_score: 70, weight: 70 }],
  'CA 40 + Exam 60': [{ name: 'CA', max_score: 40, weight: 40 }, { name: 'Exam', max_score: 60, weight: 60 }],
}
const DEFAULT_LEVELS = ['100', '200', '300', '400', '500', '600']
const blankCourse = () => ({ code: '', title: '', credit_unit: '', course_type: '' })
const CHUNK = 300
const btn = 'btn-primary btn-sm btn'
const btn2 = 'btn-secondary btn-sm btn'

export default function LevelCoordinationPage() {
  const tx = useTx('auto.soloLecturerLevelPage')
  const t = useTranslations('soloLevelPage')
  const supabase = useMemo(() => createClient() as any, [])
  const [ctx, setCtx] = useState<Row | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [termId, setTermId] = useState('')
  const [level, setLevel] = useState('')
  const [programme, setProgramme] = useState('')
  const [components, setComponents] = useState<Component[]>([])
  const [quick, setQuick] = useState<Row[]>(() => Array.from({ length: 5 }, blankCourse))
  const [quickRes, setQuickRes] = useState<Row[] | null>(null)
  const [tables, setTables] = useState<ParsedTable[]>([])
  const [fileName, setFileName] = useState('')
  const [source, setSource] = useState<'excel' | 'paste'>('excel')
  const [pasteText, setPasteText] = useState('')
  const [resIdx, setResIdx] = useState(-1)
  const [catIdx, setCatIdx] = useState(-1)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [report, setReport] = useState<Row | null>(null)
  const [confirmPartial, setConfirmPartial] = useState(false)
  const [sheet, setSheet] = useState<LevelSheet | null>(null)
  const [paid, setPaid] = useState(true)
  const [totalStudents, setTotalStudents] = useState(0)
  const [open, setOpen] = useState<string | null>(null)
  const [regText, setRegText] = useState('')
  const [regMsg, setRegMsg] = useState('')
  const [regPending, setRegPending] = useState<RegRow[]>([])
  const [regFile, setRegFile] = useState('')
  const [lects, setLects] = useState<Record<string, { mine: boolean; name: string }>>({})
  const [regCourses, setRegCourses] = useState<Row[]>([])
  const [regTick, setRegTick] = useState(0)
  const [dash, setDash] = useState<Row | null>(null)
  const [singleCourse, setSingleCourse] = useState('')

  const loadCtx = useCallback(async (tid?: string) => {
    const { data, error: e } = await supabase.rpc('personal_level_context', { p_term_id: (tid ?? termId) || null })
    if (e) { setError(e.message); return }
    setCtx(data as Row)
    setError(null)
  }, [supabase, termId])
  useEffect(() => { void loadCtx() }, [loadCtx])

  const cleanComps = () => components.filter(c => String(c.name).trim()).map(c => ({ name: String(c.name).trim(), max_score: Number(c.max_score), weight: Number(c.weight) }))
  const weightTotal = components.reduce((a, c) => a + (Number(c.weight) || 0), 0)
  const term = (ctx?.terms ?? []).find((t: Row) => t.id === termId)
  const levels = Array.from(new Set([...(ctx?.levels ?? []), ...DEFAULT_LEVELS])).sort()

  async function enable() {
    const { error: e } = await supabase.rpc('personal_set_coordinator', { p_enabled: true })
    if (e) toast.error(e.message); else { toast.success(t('toastLevelOn')); void loadCtx() }
  }

  function setTable(input: ParsedTable[]) {
    const list = mergeCourseSheets(input)
    setTables(list); setReport(null)
    const cat = list.findIndex(t => /catalogue|catalog/i.test(t.sheet))
    let res = list.findIndex(t => /result|score/i.test(t.sheet))
    if (res < 0) res = list.findIndex((t, i) => i !== cat && t.headers.length > 0 && t.rows.length > 0 && !/instruction|information/i.test(t.sheet))
    setCatIdx(cat); setResIdx(res)
    setMapping(res >= 0 ? autoMap(list[res].headers, withExtras(components, list[res])) : {})
  }
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    try { setFileName(f.name); setSource('excel'); setTable(await readWorkbook(f)) } catch { toast.error(t('toastFileUnreadable')) }
  }
  function readPaste() {
    if (!pasteText.trim()) return
    setFileName('Pasted data'); setSource('paste'); setTable([parsePasted(pasteText)])
  }
  function changeResSheet(i: number) { setResIdx(i); setMapping(i >= 0 ? autoMap(tables[i].headers, withExtras(components, tables[i])) : {}); setReport(null) }

  async function registerCore() {
    if (!termId || !level.trim()) { toast.error(t('toastChooseBoth')); return }
    setBusy(true)
    const { data, error: e } = await supabase.rpc('personal_level_register_core', { p_term_id: termId, p_level: level, p_programme: programme || null })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    setRegMsg(t('toastRegSummary', { registered: data.registered, courses: data.courses, students: data.students, already: data.already }))
    void loadCtx()
  }
  async function registerRows(rows: { matric: string; course_code: string; reg_type: string }[]) {
    if (!termId) { toast.error(t('toastChooseSemester')); return false }
    if (rows.length === 0) { toast.error(t('toastNothingToRegister')); return false }
    setBusy(true)
    const { data, error: e } = await supabase.rpc('personal_level_register_list', { p_term_id: termId, p_rows: rows })
    setBusy(false)
    if (e) { toast.error(e.message); return false }
    const errs = (data.errors ?? []) as Row[]
    const base = t('toastRegRows', { registered: data.registered, already: data.already })
    setRegMsg(errs.length
      ? base + t('toastRegRowsErrors', { n: errs.length, list: errs.slice(0, 3).map(x => (x.matric ?? '') + ' ' + (x.course ?? '') + ' - ' + x.message).join('; ') })
      : base + '.')
    void loadCtx()
    return true
  }
  useEffect(() => {
    if (!termId) { setLects({}); return }
    void supabase.from('personal_courses').select('code, taught_by_me, lecturer_name').eq('term_id', termId).then(({ data }: { data: any }) => {
      const m: Record<string, { mine: boolean; name: string }> = {}
      for (const r of (data ?? []) as Row[]) m[String(r.code).split(' ').join('').toUpperCase()] = { mine: r.taught_by_me !== false, name: String(r.lecturer_name ?? '') }
      setLects(m)
    })
  }, [termId, ctx])

  useEffect(() => {
    if (!termId || !level.trim()) { setRegCourses([]); return }
    void supabase.rpc('personal_level_course_register', { p_term_id: termId, p_level: level, p_programme: programme || null }).then(({ data }: { data: any }) => setRegCourses(Array.isArray(data) ? data : []))
  }, [termId, level, programme, ctx, regTick])

  useEffect(() => {
    if (!termId || !level.trim()) { setDash(null); return }
    void supabase.rpc('personal_level_dashboard', { p_term_id: termId, p_level: level, p_programme: programme || null }).then(({ data }: { data: any }) => setDash(data && typeof data === 'object' ? data : null))
  }, [termId, level, programme, ctx, regTick])

  async function downloadRegTemplate() {
    if (!termId) { toast.error(t('toastChooseSemester')); return }
    const { data: sts, error: e1 } = await supabase.from('personal_students').select('matric_no, full_name, level, status').eq('status', 'active').order('matric_no').limit(3000)
    if (e1) { toast.error(e1.message); return }
    const courses = ((ctx?.courses ?? []) as Row[]).map(c => ({ code: String(c.code), title: String(c.title ?? ''), type: String(c.course_type ?? ''), level: String(c.level ?? '') }))
    if (courses.length === 0) { toast.error(t('toastNoCoursesForSemester')); return }
    await downloadRegistrationTemplate({ session: term?.session ?? '', semester: term?.name ?? '', level }, courses,
      ((sts ?? []) as Row[]).map(s => ({ matric: String(s.matric_no), name: String(s.full_name), level: String(s.level ?? '') })))
  }
  async function onRegFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    try {
      const parsed = parseRegistrations(await readWorkbook(f))
      setRegFile(f.name); setRegPending(parsed.rows)
      if (parsed.error) toast.error(parsed.error)
      else toast.success(t('toastRegrows', { n: parsed.rows.length }))
    } catch { toast.error(t('toastFileUnreadable')) }
  }
  async function registerList() {
    const rows = regText.split(/\r?\n/).map(l => l.split(/[,\t;]/).map(x => x.trim())).filter(p => p[0] && p[1]).map(p => ({ matric: p[0], course_code: p[1], reg_type: p[2] ?? '' }))
    if (await registerRows(rows)) setRegText('')
  }
  async function registerUnregistered(type: string) {
    const rows = ((report?.agg.unreg ?? []) as Row[]).map(u => ({ matric: String(u.matric), course_code: String(u.course), reg_type: type }))
    if (await registerRows(rows)) await check()
  }

  async function saveQuick() {
    if (!termId) { toast.error(t('toastChooseSemester')); return }
    const list = quick.filter(c => String(c.code).trim() || String(c.title).trim())
    if (list.length === 0) { toast.error(t('toastPickAtLeastOne')); return }
    setBusy(true)
    const { data, error: e } = await supabase.rpc('personal_level_courses_apply', {
      p_term_id: termId, p_level: level || null, p_programme: programme || null, p_courses: list, p_components: cleanComps(), p_update_existing: true, p_commit: true,
    })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    await supabase.rpc('personal_level_set_lecturers', { p_term_id: termId, p_rows: list.filter(c => String(c.code).trim()).map(c => ({ code: String(c.code).trim(), taught_by_me: !String((c as Row).lecturer ?? '').trim(), lecturer_name: String((c as Row).lecturer ?? '').trim() || null })) })
    setQuickRes(data.courses as Row[])
    toast.success(t('toastQuickResult', { created: data.created, updated: data.updated }))
    void loadCtx()
  }

  async function sendChunks(rows: ImportRow[], commit: boolean, partial: boolean) {
    const agg: Row = { unreg: [], accepted: 0, rejected: 0, duplicates: 0, new_scores: 0, updated_scores: 0, unchanged_scores: 0, incomplete_records: 0, new_enrolments: 0, warnings: 0, issues: [], unknown: [] }
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK).map(r => ({ matric: r.matric, name: r.name, course_code: r.course_code, scores: r.scores, row: r.row }))
      const { data, error: e } = await supabase.rpc('personal_level_scores_apply', { p_term_id: termId, p_level: level || null, p_rows: slice, p_commit: commit, p_allow_partial: partial })
      if (e) throw new Error(e.message)
      for (const k of ['accepted', 'rejected', 'duplicates', 'new_scores', 'updated_scores', 'unchanged_scores', 'incomplete_records', 'new_enrolments', 'warnings']) agg[k] += Number(data[k] ?? 0)
      agg.issues.push(...(data.issues ?? []))
      for (const u of data.unregistered ?? []) agg.unreg.push(u)
      for (const u of data.unknown_students ?? []) if (!agg.unknown.some((x: Row) => String(x.matric).toLowerCase() === String(u.matric).toLowerCase())) agg.unknown.push(u)
      setProgress(`${Math.min(i + CHUNK, rows.length)} of ${rows.length} records`)
    }
    return agg
  }

  async function check() {
    if (!termId || !level.trim()) { toast.error(t('toastChooseBoth')); return }
    const tbl0 = tables[resIdx]
    const tbl = singleCourse && tbl0 ? { ...tbl0, headers: [...tbl0.headers, 'Course Code (selected)'], rows: tbl0.rows.map((r: any) => [...r, singleCourse]) } : tbl0
    if (!tbl) { toast.error(t('toastLoadFirst')); return }
    if (!mapping.matric || (!mapping.course_code && !singleCourse)) { toast.error(t('toastMapRequired')); return }
    setBusy(true); setReport(null); setProgress('Checking...')
    try {
      const built = buildRows(tbl, singleCourse ? { ...mapping, course_code: 'Course Code (selected)' } : mapping, withExtras(components, tbl))
      const info = courseInfoFrom(built.rows, catIdx >= 0 ? extractCatalogue(tables[catIdx]) : [])
      let statuses: Row[] = []
      if (info.size > 0) {
        const cc = await supabase.rpc('personal_level_courses_apply', {
          p_term_id: termId, p_level: level || null, p_programme: programme || null,
          p_courses: Array.from(info.values()).map(c => ({ code: c.code, title: c.title, credit_unit: c.credit_unit, course_type: c.course_type })),
          p_components: cleanComps(), p_update_existing: false, p_commit: false,
        })
        if (cc.error) throw new Error(cc.error.message)
        statuses = cc.data.courses as Row[]
      }
      const blocked = new Set(statuses.filter(s => s.status === 'created' || s.status === 'error').map(s => s.code))
      const sendable = built.rows.filter(r => !blocked.has(r.course_code))
      const agg = sendable.length ? await sendChunks(sendable, false, false) : { unreg: [], accepted: 0, rejected: 0, duplicates: 0, new_scores: 0, updated_scores: 0, unchanged_scores: 0, incomplete_records: 0, new_enrolments: 0, warnings: 0, issues: [], unknown: [] }
      const clientIssues = built.problems.map(p => ({ row: p.row, matric: '', course: '', severity: p.message.startsWith('Duplicate') ? 'info' : 'error', message: p.message }))
      const courseIssues = statuses.filter(s => s.status === 'error').map(s => ({ row: '', matric: '', course: s.code, severity: 'error', message: s.message }))
      setReport({ built, info, statuses, agg, sendable, waiting: built.rows.length - sendable.length, issues: [...clientIssues, ...courseIssues, ...agg.issues],
        students: new Set(built.rows.map(r => r.matric.toLowerCase())).size })
    } catch (e: any) { toast.error(e?.message ?? t('toastImportFail')) } finally { setBusy(false); setProgress('') }
  }

  async function createMissing() {
    if (!report) return
    setBusy(true)
    const list = Array.from((report.info as Map<string, any>).values()).filter(c => (report.statuses as Row[]).some(s => s.code === c.code && s.status === 'created'))
    const { data, error: e } = await supabase.rpc('personal_level_courses_apply', {
      p_term_id: termId, p_level: level || null, p_programme: programme || null,
      p_courses: list.map(c => ({ code: c.code, title: c.title, credit_unit: c.credit_unit, course_type: c.course_type })), p_components: cleanComps(), p_update_existing: false, p_commit: true,
    })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    await supabase.rpc('personal_level_set_lecturers', { p_term_id: termId, p_rows: list.map(c => ({ code: c.code, taught_by_me: false, lecturer_name: null })) })
    toast.success(t('toastQuickResult', { created: data.created, updated: 0 }))
    await loadCtx()
    await check()
  }

  async function addUnknown() {
    if (!report) return
    setBusy(true)
    const { data, error: e } = await supabase.rpc('personal_import_students', { p_rows: (report.agg.unknown as Row[]).map(u => ({ matric: u.matric, name: u.name ?? '', programme: programme || null, level: level || null })) })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    if ((data.errors ?? []).length) toast.error(`${data.errors.length} student(s) could not be added: ${data.errors[0].message}`)
    else toast.success(`${data.created} student(s) added to your class list`)
    await check()
  }

  async function apply() {
    if (!report) return
    if (report.agg.rejected > 0 && !confirmPartial) { toast.error(t('toastPartialConfirm')); return }
    setBusy(true)
    try {
      const agg = await sendChunks(report.sendable as ImportRow[], true, report.agg.rejected > 0)
      await supabase.rpc('personal_level_import_log', {
        p_term_id: termId, p_level: level || null, p_programme: programme || null, p_source: source, p_file_name: fileName || null,
        p_summary: { courses: report.info.size, students: report.students, rows: report.built.rows.length, accepted: agg.accepted, rejected: agg.rejected, unchanged: agg.unchanged_scores, new_scores: agg.new_scores, updated_scores: agg.updated_scores },
        p_errors: [...report.issues.filter((i: Row) => i.severity === 'error'), ...agg.issues.filter((i: Row) => i.severity === 'error')],
      })
      toast.success(t('toastImportDrafts', { n: agg.accepted }))
      setReport(null); setConfirmPartial(false)
      await loadCtx()
    } catch (e: any) { toast.error(e?.message ?? t('toastImportFail')) } finally { setBusy(false); setProgress('') }
  }

  async function downloadPrefilled() {
    if (!termId || !level.trim()) { toast.error(t('toastChooseBoth')); return }
    const { data, error: e } = await supabase.rpc('personal_level_registry', { p_term_id: termId, p_level: level, p_programme: programme || null })
    if (e) { toast.error(e.message); return }
    const list = ((data?.courses ?? []) as RegistryCourse[]).filter(c => c.students.length > 0)
    if (list.length === 0) { toast.error(t('toastNoRegisteredStudents')); return }
    const info = { session: term?.session ?? '', semester: term?.name ?? '', department: ctx?.profile?.department ?? '', programme: programme || (ctx?.profile?.programme ?? ''), level, coordinator: '' }
    await downloadRegisteredTemplate(info, list, lects)
  }

  async function loadSheet() {
    if (!termId || !level.trim()) { toast.error(t('toastChooseBoth')); return }
    setBusy(true)
    const { data, error: e } = await supabase.rpc('personal_level_sheet', { p_term_id: termId, p_level: level, p_programme: programme || null })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    const fullSheet = data as LevelSheet
    const gate = await supabase.rpc('personal_level_export_gate', { p_term_id: termId })
    const unlocked = !gate.error
    setPaid(unlocked)
    setTotalStudents(fullSheet.students.length)
    setSheet(unlocked ? fullSheet : { ...fullSheet, students: fullSheet.students.slice(0, 10) })
  }
  async function exportAs(kind: 'xlsx' | 'pdf') {
    if (!sheet) return
    const g = await supabase.rpc('personal_level_export_gate', { p_term_id: termId })
    if (g.error) { toast.error(g.error.message); return }
    if (kind === 'xlsx') await downloadLevelXlsx(sheet); else await downloadLevelPdf(sheet).catch(() => toast.error(tx('thePdfCouldNotBe')))
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!ctx) return <p className="text-sm text-ink-muted">{t('loading')}</p>
  if (!ctx.enabled) {
    return (
      <div className="max-w-2xl flex flex-col gap-3">
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('disabledSub')}</p>
        <p className="text-sm text-ink-muted">{t('disabledNote')}</p>
        <div><button className={btn} onClick={enable}>{t('enableButton')}</button></div>
      </div>
    )
  }

  const resTable = tables[resIdx]
  const fieldKeys = Object.keys(FIELD_LABELS)
  const cols = sheet ? courseColumns(sheet) : []
  const toCreate = report ? (report.statuses as Row[]).filter(s => s.status === 'created') : []
  const agg = report?.agg

  const statTiles = dash ? [
    [t('statStudents'), dash.students],
    [t('statCourses'), dash.courses + ' (' + dash.courses_finalised + ' finalised)'],
    [t('statRegistrations'), dash.registrations],
    [t('statScoresEntered'), dash.entered + ' of ' + dash.expected],
    [t('statResultsSubmitted'), dash.submitted],
    [t('statResultsPending'), dash.pending],
    [t('statIncomplete'), dash.students_incomplete],
    [t('statFailures'), dash.students_with_failures],
  ] : []

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div>
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{t('titleSub')}</p>
      </div>

      <section className="card p-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-ink-muted">{t('semesterLabel')}
          <select className="input input-sm" value={termId} onChange={e => { setTermId(e.target.value); setReport(null); setSheet(null); void loadCtx(e.target.value) }}>
            <option value="">{t('semesterChoose')}</option>
            {(ctx.terms ?? []).map((t2: Row) => <option key={t2.id} value={t2.id}>{t2.session} - {t2.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">{t('levelLabel')}
          <input className="input input-sm" list="lc-levels" value={level} onChange={e => setLevel(e.target.value)} placeholder={t('levelPlaceholder')} />
          <datalist id="lc-levels">{levels.map((l: any) => <option key={String(l)} value={String(l)} />)}</datalist>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">{t('programmeLabel')}
          <input className="input input-sm" value={programme} onChange={e => setProgramme(e.target.value)} placeholder={ctx.profile?.programme ?? ''} />
        </label>
        {(ctx.terms ?? []).length === 0 && <p className="text-xs text-amber-700">{t('noTermsNote')}</p>}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('s1Title')}</h2>
        <p className="text-xs text-ink-muted">{t('s1Sub')}</p>
        <div className="flex flex-wrap gap-2">
          {Object.keys(PRESETS).map(k => <button key={k} className={btn2} onClick={() => setComponents(PRESETS[k].map(c => ({ ...c })))}>{k}</button>)}
          <button className={btn2} onClick={() => setComponents([...components, { name: '', max_score: 100, weight: 0 }])}>{t('addComponent')}</button>
        </div>
        {components.map((c, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
            <input className="input input-sm w-36" placeholder={t('compName')} value={c.name} onChange={e => setComponents(components.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
            <label className="text-xs text-ink-muted">{t('compMax')} <input className="input input-sm w-20" value={c.max_score} onChange={e => setComponents(components.map((x, j) => j === i ? { ...x, max_score: e.target.value } : x))} /></label>
            <label className="text-xs text-ink-muted">{t('compWeight')} <input className="input input-sm w-20" value={c.weight} onChange={e => setComponents(components.map((x, j) => j === i ? { ...x, weight: e.target.value } : x))} /></label>
            <button className="text-xs text-red-600" onClick={() => setComponents(components.filter((_, j) => j !== i))}>{t('remove')}</button>
          </div>
        ))}
        <p className={'text-xs ' + (components.length === 0 || Math.abs(weightTotal - 100) < 0.001 ? 'text-ink-muted' : 'text-red-600')}>{t('weightSum', { n: weightTotal })}</p>
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('s2Title')}</h2>
        <div className="overflow-x-auto">
          <table className="text-sm"><thead><tr className="text-left text-xs text-ink-muted"><th className="pr-2">{t('thCode')}</th><th className="pr-2">{t('thTitle')}</th><th className="pr-2">{t('thCredits')}</th><th className="pr-2">{t('thType')}</th><th className="pr-2">{t('thTaughtBy')}</th></tr></thead>
            <tbody>{quick.map((c, i) => (
              <tr key={i}>
                <td className="pr-2 py-1"><input className="input input-sm w-28" value={c.code} onChange={e => setQuick(quick.map((x, j) => j === i ? { ...x, code: e.target.value } : x))} /></td>
                <td className="pr-2"><input className="input input-sm w-64" value={c.title} onChange={e => setQuick(quick.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} /></td>
                <td className="pr-2"><input className="input input-sm w-20" value={c.credit_unit} onChange={e => setQuick(quick.map((x, j) => j === i ? { ...x, credit_unit: e.target.value } : x))} /></td>
                <td className="pr-2"><select className="input input-sm" value={c.course_type} onChange={e => setQuick(quick.map((x, j) => j === i ? { ...x, course_type: e.target.value } : x))}><option value="">-</option><option value="compulsory">{t('courseTypeCompulsory')}</option><option value="elective">{t('courseTypeElective')}</option></select></td>
                <td className="pr-2"><input className="input input-sm w-44" value={String((c as Row).lecturer ?? '')} onChange={e => setQuick(quick.map((x, j) => j === i ? ({ ...x, lecturer: e.target.value } as any) : x))} placeholder={t('lecturerNamePh')} /></td>
              </tr>))}</tbody></table>
        </div>
        <div className="flex gap-2"><button className={btn2} onClick={() => setQuick([...quick, blankCourse()])}>{t('addRow')}</button><button className={btn} disabled={busy} onClick={saveQuick}>{t('saveAllCourses')}</button></div>
        {quickRes && <ul className="text-xs list-disc list-inside">{quickRes.map((r, i) => <li key={i} className={r.status === 'error' ? 'text-red-600' : ''}>{r.code}: {r.status} - {r.message}</li>)}</ul>}
        {termId && (ctx.courses ?? []).length > 0 && (
          <div className="text-xs text-ink-muted">
            {t('coursesInSemester', {
              list: (ctx.courses as Row[]).map(c => {
                const l = lects[String(c.code).split(' ').join('').toUpperCase()]
                return `${c.code} (${c.status}${c.level ? ', L' + c.level : ''}, ${l ? (l.mine ? t('courseMine') : (l.name || t('courseOtherLecturer'))) : t('courseMine')})`
              }).join('; ')
            })}
          </div>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-ink">{t('dashTitle')}</h2>
          {dash && <button className={btn2} onClick={() => void downloadLevelReports(dash, { session: term?.session ?? '', semester: term?.name ?? '', level })}>{t('dashDownload')}</button>}
        </div>
        {!dash ? <p className="text-sm text-ink-muted">{t('dashPick')}</p> : (
          <>
            <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
              {statTiles.map(([k, v]) => (
                <div key={String(k)} className="rounded border border-surface-100 p-3"><div className="text-xs text-ink-muted">{k}</div><div className="text-lg font-semibold text-ink">{String(v)}</div></div>))}
            </div>
            <p className="text-xs text-ink-muted">
              {t('dashNoteProvisional')} {Number(dash.pending) > 0 ? t('dashNotePending') : t('dashNoteFinal')}
            </p>
            <details className="text-sm"><summary className="cursor-pointer font-medium text-ink">{t('dashMissingTitle', { n: (dash.missing ?? []).length })}</summary>
              <p className="text-xs text-ink-muted py-1">{t('dashMissingSub')}</p>
              <div className="overflow-x-auto"><table className="text-sm w-full"><thead><tr className="text-left text-xs text-ink-muted"><th className="pr-3">{t('thMatric')}</th><th className="pr-3">{t('thName')}</th><th className="pr-3">{t('thCourse')}</th><th className="pr-3">{t('thType')}</th><th>{t('thScoresMissing')}</th></tr></thead>
                <tbody>{(dash.missing ?? []).slice(0, 200).map((m: Row, i: number) => <tr key={i} className="border-t border-surface-100"><td className="pr-3 py-1">{m.matric}</td><td className="pr-3">{m.name}</td><td className="pr-3">{m.course}</td><td className="pr-3">{m.type}</td><td>{m.missing} {tx('of')} {m.of}</td></tr>)}</tbody></table></div>
            </details>
            <details className="text-sm"><summary className="cursor-pointer font-medium text-ink">{t('dashOutstandingTitle', { n: (dash.outstanding ?? []).length })}</summary>
              <p className="text-xs text-ink-muted py-1">{t('dashOutstandingSub')}</p>
              <div className="overflow-x-auto"><table className="text-sm w-full"><thead><tr className="text-left text-xs text-ink-muted"><th className="pr-3">{t('thMatric')}</th><th className="pr-3">{t('thName')}</th><th className="pr-3">{t('thCourse')}</th><th className="pr-3">{t('thType')}</th><th>{t('thReason')}</th></tr></thead>
                <tbody>{(dash.outstanding ?? []).slice(0, 200).map((m: Row, i: number) => <tr key={i} className="border-t border-surface-100"><td className="pr-3 py-1">{m.matric}</td><td className="pr-3">{m.name}</td><td className="pr-3">{m.course}</td><td className="pr-3">{m.type}</td><td>{m.reason}</td></tr>)}</tbody></table></div>
            </details>
            <details className="text-sm"><summary className="cursor-pointer font-medium text-ink">{t('dashCourseStatsTitle')}</summary>
              <div className="overflow-x-auto py-1"><table className="text-sm w-full"><thead><tr className="text-left text-xs text-ink-muted"><th className="pr-3">{t('thCode')}</th><th className="pr-3">{t('thTitle')}</th><th className="pr-3">{t('thRegistered')}</th><th className="pr-3">{t('thResults')}</th><th className="pr-3">{t('thPassed')}</th><th className="pr-3">{t('thFailed')}</th><th className="pr-3">{t('thPassRate')}</th><th>{t('thAverage')}</th></tr></thead>
                <tbody>{(dash.course_stats ?? []).map((c: Row, i: number) => <tr key={i} className="border-t border-surface-100"><td className="pr-3 py-1">{c.code}</td><td className="pr-3">{c.title}</td><td className="pr-3">{c.registered}</td><td className="pr-3">{c.results}</td><td className="pr-3">{c.passed}</td><td className="pr-3">{c.failed}</td><td className="pr-3">{Number(c.results) > 0 ? Math.round((100 * Number(c.passed)) / Number(c.results)) + '%' : '-'}</td><td>{c.average ?? '-'}</td></tr>)}</tbody></table></div>
              <p className="text-xs text-ink-muted pt-2">{t('gpaDistLabel')}</p>
              <ul className="text-xs">{(dash.gpa_dist ?? []).map((d: Row, i: number) => <li key={i} className="flex items-center gap-2 py-0.5"><span className="w-44">{d.label}</span><span className="h-2 bg-brand-600 rounded" style={{ width: Math.max(2, Number(d.students) * 24) + 'px' }} /><span>{d.students}</span></li>)}</ul>
            </details>
          </>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('followupTitle')}</h2>
        <p className="text-xs text-ink-muted">{t('followupSub')}</p>
        {(() => {
          const NL = String.fromCharCode(10)
          const groups: Record<string, Row[]> = {}
          for (const r of regCourses) {
            if (r.taught_by_me !== false || r.status === 'finalised') continue
            const left = Math.max(Number(r.expected) - Number(r.entered), 0)
            if (left <= 0 && Number(r.components) > 0) continue
            const k = String(r.lecturer_name || t('lecturerNotSetFull'))
            ;(groups[k] = groups[k] ?? []).push(r)
          }
          const names = Object.keys(groups)
          if (names.length === 0) return <p className="text-sm text-ink-muted">{t('followupNone')}</p>
          return (
            <ul className="flex flex-col divide-y divide-surface-100 text-sm">
              {names.map(n => {
                const cs = groups[n]
                const lines = cs.map(c => t('reminderLine', {
                  code: c.code,
                  title: c.title,
                  n: c.registered,
                  detail: Number(c.components) === 0
                    ? t('reminderLineNoComponents')
                    : t('reminderLineOutstanding', { n: Math.max(Number(c.expected) - Number(c.entered), 0), total: c.expected })
                }))
                const body = t('reminderBody', {
                  name: n === t('lecturerNotSetFull') ? t('reminderColleague') : n,
                  level,
                  session: term?.session ?? '',
                  term: term?.name ?? '',
                  lines: lines.join(NL),
                })
                const subject = t('reminderSubject', { codes: cs.map(c => c.code).join(', ') })
                return (
                  <li key={n} className="py-2 flex flex-wrap items-start justify-between gap-2">
                    <span><b>{n}</b><br /><span className="text-xs text-ink-muted">{cs.map(c => c.code + ' (' + (Number(c.components) === 0 ? t('noComponents') : Math.max(Number(c.expected) - Number(c.entered), 0) + ' outstanding') + ')').join(', ')}</span></span>
                    <span className="flex gap-2">
                      <button className={btn2} onClick={() => { void navigator.clipboard.writeText(body).then(() => toast.success(t('toastReminderCopied'))) }}>{t('copyReminder')}</button>
                      <a className={btn2} href={'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)}>{t('email')}</a>
                    </span>
                  </li>
                )
              })}
            </ul>
          )
        })()}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-ink">{t('registerTitle')}</h2>
          <button className={btn2} onClick={() => setRegTick(regTick + 1)}>{t('refresh')}</button>
        </div>
        <p className="text-xs text-ink-muted">{t('registerSub')}</p>
        {regCourses.length === 0 ? <p className="text-sm text-ink-muted">{t('registerPick')}</p> : (
          <>
            <p className="text-xs text-ink-muted">{t('registerSummary', { courses: regCourses.length, regs: regCourses.reduce((a, r) => a + Number(r.registered), 0), mine: regCourses.filter(r => r.taught_by_me !== false).length })}</p>
            <div className="overflow-x-auto">
              <table className="text-sm w-full">
                <thead><tr className="text-left text-xs text-ink-muted"><th className="pr-3">{t('thCode')}</th><th className="pr-3">{t('thTitle')}</th><th className="pr-3">{t('thUnits')}</th><th className="pr-3">{t('thType')}</th><th className="pr-3">{t('thLecturer')}</th><th className="pr-3">{t('thRegistered')}</th><th className="pr-3">{t('thScoresEntered')}</th><th className="pr-3">{t('thMissing')}</th><th className="pr-3">{t('thProgress')}</th><th className="pr-3">{t('thStatus')}</th><th>{t('thLastUpdate')}</th></tr></thead>
                <tbody>{regCourses.map(r => (
                  <tr key={String(r.id)} className="border-t border-surface-100">
                    <td className="pr-3 py-1 font-medium"><a href={'/solo-lecturer/courses/' + r.id} className="hover:underline">{r.code}</a></td>
                    <td className="pr-3">{r.title}</td>
                    <td className="pr-3">{r.credit_unit}</td>
                    <td className="pr-3">{r.course_type || '-'}</td>
                    <td className="pr-3">{r.taught_by_me !== false ? t('lecturerMe') : (r.lecturer_name || t('lecturerNotSet'))}</td>
                    <td className="pr-3">{r.registered}</td>
                    <td className="pr-3">{Number(r.components) === 0 ? t('noComponents') : r.entered + ' of ' + r.expected}</td>
                    <td className="pr-3">{Number(r.components) === 0 ? '-' : Math.max(Number(r.expected) - Number(r.entered), 0)}</td>
                    <td className="pr-3">{Number(r.expected) > 0 ? Math.round((100 * Number(r.entered)) / Number(r.expected)) + '%' : '-'}</td>
                    <td className="pr-3">{r.status}</td>
                    <td>{r.last_update ? String(r.last_update).slice(0, 10) : '-'}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('s3Title')}</h2>
        <p className="text-xs text-ink-muted">{t('s3Sub')}</p>
        <div><button className={btn} disabled={busy} onClick={registerCore}>{t('registerCore')}</button></div>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">{t('electivesLabel')}
          <textarea className="input font-mono text-xs" rows={4} value={regText} onChange={e => setRegText(e.target.value)} placeholder={t('electivesPh')} />
        </label>
        <div><button className={btn2} disabled={busy || !regText.trim()} onClick={registerList}>{t('registerList')}</button></div>
        <div className="flex flex-wrap items-center gap-2 border-t border-surface-100 pt-3">
          <button className={btn2} onClick={() => void downloadRegTemplate()}>{t('downloadRegTemplate')}</button>
          <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={onRegFile} className="text-sm" />
          {regPending.length > 0 && <button className={btn} disabled={busy} onClick={async () => { if (await registerRows(regPending)) { setRegPending([]); setRegFile('') } }}>{t('registerFromFile', { n: regPending.length, file: regFile })}</button>}
        </div>
        {regMsg && <p className="text-xs text-ink-muted">{regMsg}</p>}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('s4Title')}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn2} onClick={() => void downloadPrefilled()}>{t('downloadPrefilled')}</button>
          <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={onFile} className="text-sm" />
        </div>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">{t('pasteLabel')}
          <textarea className="input font-mono text-xs" rows={4} value={pasteText} onChange={e => setPasteText(e.target.value)} />
        </label>
        <div><button className={btn2} onClick={readPaste} disabled={!pasteText.trim()}>{t('readPaste')}</button></div>

        {tables.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-surface-100 pt-3">
            <p className="text-xs text-ink-muted">{fileName}: {tables.map(t2 => `${t2.sheet} (${t2.rows.length} rows)`).join(', ')}</p>
            <div className="flex flex-wrap gap-3 text-xs text-ink-muted">
              <label>{t('resultsSheet')} <select className="input input-sm" value={resIdx} onChange={e => changeResSheet(Number(e.target.value))}><option value={-1}>{t('notInSheet')}</option>{tables.map((t2, i) => <option key={i} value={i}>{t2.sheet}</option>)}</select></label>
              <label>{t('catalogueSheet')} <select className="input input-sm" value={catIdx} onChange={e => { setCatIdx(Number(e.target.value)); setReport(null) }}><option value={-1}>{t('notInSheet')}</option>{tables.map((t2, i) => <option key={i} value={i}>{t2.sheet}</option>)}</select></label>
            </div>
            <label className="flex flex-col gap-1 text-xs text-ink-muted max-w-md">{t('singleCourseLabel')}
              <select className="input input-sm" value={singleCourse} onChange={e => { setSingleCourse(e.target.value); setReport(null) }}>
                <option value="">{t('singleCourseNone')}</option>
                {((ctx.courses ?? []) as Row[]).map(c => <option key={String(c.id ?? c.code)} value={String(c.code)}>{String(c.code)} {String(c.title ?? '')}</option>)}
              </select>
            </label>
            {resTable && (
              <div className="grid gap-2 md:grid-cols-3">
                {fieldKeys.map(f => (
                  <label key={f} className="flex flex-col gap-1 text-xs text-ink-muted">{FIELD_LABELS[f]}
                    <select className="input input-sm" value={mapping[f] ?? ''} onChange={e => { setMapping({ ...mapping, [f]: e.target.value }); setReport(null) }}><option value="">{t('notInSheet')}</option>{resTable.headers.filter(Boolean).map(h => <option key={h} value={h}>{h}</option>)}</select>
                  </label>))}
                {withExtras(components, resTable).filter(c => c.name.trim()).map(c => (
                  <label key={c.name} className="flex flex-col gap-1 text-xs text-ink-muted">{t('scorePrefix', { name: c.name })}
                    <select className="input input-sm" value={mapping['comp:' + c.name] ?? ''} onChange={e => { setMapping({ ...mapping, ['comp:' + c.name]: e.target.value }); setReport(null) }}><option value="">{t('notInSheet')}</option>{resTable.headers.filter(Boolean).map(h => <option key={h} value={h}>{h}</option>)}</select>
                  </label>))}
              </div>
            )}
            <div className="flex items-center gap-2"><button className={btn} disabled={busy} onClick={check}>{t('checkImport')}</button>{progress && <span className="text-xs text-ink-faint">{progress}</span>}</div>
          </div>
        )}

        {report && agg && (
          <div className="flex flex-col gap-2 border-t border-surface-100 pt-3">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-center text-xs">
              {[
                [t('statsCourses'), report.info.size], [t('statsStudents'), report.students], [t('statsRecords'), report.built.rows.length],
                [t('statsAccepted'), agg.accepted], [t('statsRejected'), agg.rejected + report.built.problems.length],
                [t('statsDuplicates'), agg.duplicates], [t('statsNewScores'), agg.new_scores], [t('statsChangedScores'), agg.updated_scores],
                [t('statsUnchanged'), agg.unchanged_scores], [t('statsMissingScores'), agg.incomplete_records],
                [t('statsNewEnrolments'), agg.new_enrolments], [t('statsWarnings'), agg.warnings], [t('statsWaiting'), report.waiting]
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded border border-surface-200 p-2"><div className="text-base font-semibold">{String(v)}</div><div className="text-ink-muted">{String(k)}</div></div>))}
            </div>
            {toCreate.length > 0 && (
              <div className="text-sm rounded bg-amber-50 p-2">
                {t('coursesDontExist', { n: toCreate.length, list: toCreate.map(s => s.code).join(', ') })}
                <button className={btn + ' ml-2'} disabled={busy} onClick={createMissing}>{t('createCourses')}</button>
              </div>)}
            {agg.unknown.length > 0 && (
              <div className="text-sm rounded bg-amber-50 p-2">
                {t('unknownStudents', { n: agg.unknown.length, list: agg.unknown.slice(0, 8).map((u: Row) => u.matric).join(', ') + (agg.unknown.length > 8 ? '...' : '') })}
                <button className={btn2 + ' ml-2'} disabled={busy} onClick={addUnknown}>{t('addToClass')}</button>
              </div>)}
            {(agg.unreg ?? []).length > 0 && (
              <div className="text-sm rounded bg-amber-50 p-2">
                {t('unregPairs', { n: agg.unreg.length })}
                {(['core', 'elective', 'carryover', 'resit'] as const).map(k => (
                  <button key={k} className={btn2 + ' ml-2'} disabled={busy} onClick={() => void registerUnregistered(k)}>
                    {t(({ core: 'regTypeCore', elective: 'regTypeElective', carryover: 'regTypeCarryover', resit: 'regTypeResit' }[k]) as any)}
                  </button>))}
              </div>)}
            {report.issues.length > 0 && (
              <div>
                <button className={btn2} onClick={() => void downloadErrorReport(report.issues)}>{t('downloadErrors', { n: report.issues.length })}</button>
                <ul className="mt-2 text-xs max-h-48 overflow-y-auto list-disc list-inside">
                  {report.issues.slice(0, 60).map((i: Row, k: number) => <li key={k} className={i.severity === 'error' ? 'text-red-600' : i.severity === 'warning' ? 'text-amber-700' : 'text-ink-muted'}>{t('issueRow', { row: show(i.row), matric: i.matric, course: i.course, message: i.message })}</li>)}
                </ul>
              </div>)}
            <div className="flex flex-wrap items-center gap-3">
              {(agg.rejected > 0 || report.built.problems.some((p: Row) => !p.message.startsWith('Duplicate'))) && (
                <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={confirmPartial} onChange={e => setConfirmPartial(e.target.checked)} /> {t('confirmPartial')}</label>)}
              <button className={btn} disabled={busy || agg.accepted === 0 || (agg.rejected > 0 && !confirmPartial)} onClick={apply}>{t('importDrafts', { n: agg.accepted })}</button>
            </div>
            <p className="text-xs text-ink-muted">{t('importNote')}</p>
          </div>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('s5Title')}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} disabled={busy} onClick={loadSheet}>{t('showSheet')}</button>
          {sheet && <><button className={btn2} onClick={() => void exportAs('xlsx')}>{t('downloadXlsx')}</button><button className={btn2} onClick={() => void exportAs('pdf')}>{t('downloadPdf')}</button></>}
          {sheet && <LevelReportButtons sheet={sheet} beforeExport={async () => { const g = await supabase.rpc('personal_level_export_gate', { p_term_id: termId }); if (g.error) { toast.error(g.error.message); return false } return true }} />}
          <Link href="/solo-lecturer/billing" className="text-xs underline text-ink-muted">{t('exportsPaid')}</Link>
        </div>
        {sheet && (
          <>
            {!paid && totalStudents > sheet.students.length && (
              <div className="rounded border border-brand-200 bg-brand-50 px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
                <span>{t('previewNote', { shown: sheet.students.length, total: totalStudents })}</span>
                <Link href="/solo-lecturer/billing" className="btn-primary btn btn-sm">{t('viewAll', { n: totalStudents })}</Link>
              </div>
            )}
            <p className="text-xs text-ink-muted">
              {t('sheetMeta', {
                label: String(sheet.meta.label), session: sheet.meta.session, term: sheet.meta.term, level: sheet.meta.level,
                students: sheet.meta.student_count, provisional: sheet.meta.provisional_count
              })}{sheet.meta.truncated ? t('sheetMetaTruncated') : ''}
            </p>
            <div className="overflow-x-auto">
              <table className="text-xs w-full">
                <thead><tr className="text-left text-ink-muted border-b border-surface-100"><th className="px-2 py-2">{t('thStudent')}</th>{cols.map(c => <th key={c.key} className="px-2 py-2" title={c.name}>{c.code || c.name}{c.unit ? ` (${c.unit})` : ''}</th>)}<th className="px-2 py-2">{t('thGpa')}</th><th className="px-2 py-2">{t('thCgpa')}</th><th className="px-2 py-2">{t('thStatus')}</th></tr></thead>
                <tbody>
                  {sheet.students.map(s => (
                    <Fragment key={s.learner_id}>
                      <tr className="border-b border-surface-50 cursor-pointer hover:bg-surface-50" onClick={() => setOpen(open === s.learner_id ? null : s.learner_id)}>
                        <td className="px-2 py-2"><span className="font-medium">{s.name}</span><br /><span className="text-ink-faint">{s.matriculation_number}</span></td>
                        {cols.map(c => <td key={c.key} className={'px-2 py-2 ' + (cellText(s, c) === 'Pending' ? 'text-amber-700' : '')}>{cellText(s, c)}</td>)}
                        <td className="px-2 py-2">{show(s.semester?.gpa)}{s.provisional && s.semester?.gpa != null ? '*' : ''}</td><td className="px-2 py-2">{show(s.cumulative?.cgpa)}</td>
                        <td className={'px-2 py-2 ' + (s.provisional ? 'text-amber-700' : '')}>{s.status_label}</td>
                      </tr>
                      {open === s.learner_id && (
                        <tr className="bg-surface-50"><td colSpan={cols.length + 4} className="px-3 py-3">
                          <table className="text-xs mb-2"><thead><tr className="text-left text-ink-muted"><th className="pr-4">{t('thCourse')}</th><th className="pr-4">{t('thUnits')}</th><th className="pr-4">{t('thScore')}</th><th className="pr-4">{t('thGrade')}</th><th>{t('thGradePoints')}</th></tr></thead>
                            <tbody>
                              {(s.courses ?? []).map((c: Row, i: number) => <tr key={i}><td className="pr-4">{c.code} {c.name}</td><td className="pr-4">{show(c.credit_unit)}</td><td className="pr-4">{show(c.total_score)}</td><td className="pr-4">{show(c.grade_letter)}</td><td>{show(c.grade_points)}</td></tr>)}
                              {(s.unapproved ?? []).map((c: Row, i: number) => <tr key={'u' + i} className="text-amber-700"><td className="pr-4">{c.code} {c.name}</td><td className="pr-4">{show(c.credit_unit)}</td><td colSpan={3}>{STAGE_LABEL[c.stage] ?? c.stage}</td></tr>)}
                            </tbody></table>
                          {(s.outstanding ?? []).length > 0 && <p className="text-red-700">{t('outstanding', { list: (s.outstanding as Row[]).map(o => o.code).join(', ') })}</p>}
                          {s.cumulative?.mixed_scales && <p className="text-amber-700">{t('mixedScales')}</p>}
                        </td></tr>)}
                    </Fragment>))}
                  {sheet.students.length === 0 && <tr><td colSpan={cols.length + 4} className="px-3 py-6 text-center text-ink-faint">{t('noStudents')}</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}