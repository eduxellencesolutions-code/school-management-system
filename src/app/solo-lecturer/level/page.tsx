'use client'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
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
    if (e) toast.error(e.message); else void loadCtx()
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
    try { setFileName(f.name); setSource('excel'); setTable(await readWorkbook(f)) } catch { toast.error('That file could not be read. Save it as .xlsx or .csv and try again.') }
  }
  function readPaste() {
    if (!pasteText.trim()) return
    setFileName('Pasted data'); setSource('paste'); setTable([parsePasted(pasteText)])
  }
  function changeResSheet(i: number) { setResIdx(i); setMapping(i >= 0 ? autoMap(tables[i].headers, withExtras(components, tables[i])) : {}); setReport(null) }

  async function registerCore() {
    if (!termId || !level.trim()) { toast.error('Choose the semester and the level first.'); return }
    setBusy(true)
    const { data, error: e } = await supabase.rpc('personal_level_register_core', { p_term_id: termId, p_level: level, p_programme: programme || null })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    setRegMsg(data.registered + ' registration(s) added across ' + data.courses + ' core course(s) for ' + data.students + ' student(s). ' + data.already + ' were already registered.')
    void loadCtx()
  }
  async function registerRows(rows: { matric: string; course_code: string; reg_type: string }[]) {
    if (!termId) { toast.error('Choose the semester first.'); return false }
    if (rows.length === 0) { toast.error('Nothing to register.'); return false }
    setBusy(true)
    const { data, error: e } = await supabase.rpc('personal_level_register_list', { p_term_id: termId, p_rows: rows })
    setBusy(false)
    if (e) { toast.error(e.message); return false }
    const errs = (data.errors ?? []) as Row[]
    setRegMsg(data.registered + ' registered, ' + data.already + ' already registered' + (errs.length ? ', ' + errs.length + ' not registered: ' + errs.slice(0, 3).map(x => (x.matric ?? '') + ' ' + (x.course ?? '') + ' - ' + x.message).join('; ') : '.'))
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
    if (!termId) { toast.error('Choose the semester first.'); return }
    const { data: sts, error: e1 } = await supabase.from('personal_students').select('matric_no, full_name, level, status').eq('status', 'active').order('matric_no').limit(3000)
    if (e1) { toast.error(e1.message); return }
    const courses = ((ctx?.courses ?? []) as Row[]).map(c => ({ code: String(c.code), title: String(c.title ?? ''), type: String(c.course_type ?? ''), level: String(c.level ?? '') }))
    if (courses.length === 0) { toast.error('Create the courses for this semester first.'); return }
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
      else toast.success(parsed.rows.length + ' registration row(s) read. Press Register to save them.')
    } catch { toast.error('That file could not be read. Save it as .xlsx or .csv and try again.') }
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
    if (!termId) { toast.error('Choose the semester first.'); return }
    const list = quick.filter(c => String(c.code).trim() || String(c.title).trim())
    if (list.length === 0) { toast.error('Enter at least one course.'); return }
    setBusy(true)
    const { data, error: e } = await supabase.rpc('personal_level_courses_apply', {
      p_term_id: termId, p_level: level || null, p_programme: programme || null, p_courses: list, p_components: cleanComps(), p_update_existing: true, p_commit: true,
    })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    await supabase.rpc('personal_level_set_lecturers', { p_term_id: termId, p_rows: list.filter(c => String(c.code).trim()).map(c => ({ code: String(c.code).trim(), taught_by_me: !String((c as Row).lecturer ?? '').trim(), lecturer_name: String((c as Row).lecturer ?? '').trim() || null })) })
    setQuickRes(data.courses as Row[])
    toast.success(`${data.created} created, ${data.updated} updated`)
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
    if (!termId || !level.trim()) { toast.error('Choose the semester and the level first.'); return }
    const tbl0 = tables[resIdx]
    const tbl = singleCourse && tbl0 ? { ...tbl0, headers: [...tbl0.headers, 'Course Code (selected)'], rows: tbl0.rows.map((r: any) => [...r, singleCourse]) } : tbl0
    if (!tbl) { toast.error('Load a spreadsheet or paste your data first.'); return }
    if (!mapping.matric || (!mapping.course_code && !singleCourse)) { toast.error('Map the matriculation number and the course code columns.'); return }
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
    } catch (e: any) { toast.error(e?.message ?? 'The check failed.') } finally { setBusy(false); setProgress('') }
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
    toast.success(`${data.created} course(s) created`)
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
    if (report.agg.rejected > 0 && !confirmPartial) { toast.error('Confirm the partial import first.'); return }
    setBusy(true)
    try {
      const agg = await sendChunks(report.sendable as ImportRow[], true, report.agg.rejected > 0)
      await supabase.rpc('personal_level_import_log', {
        p_term_id: termId, p_level: level || null, p_programme: programme || null, p_source: source, p_file_name: fileName || null,
        p_summary: { courses: report.info.size, students: report.students, rows: report.built.rows.length, accepted: agg.accepted, rejected: agg.rejected, unchanged: agg.unchanged_scores, new_scores: agg.new_scores, updated_scores: agg.updated_scores },
        p_errors: [...report.issues.filter((i: Row) => i.severity === 'error'), ...agg.issues.filter((i: Row) => i.severity === 'error')],
      })
      toast.success(`${agg.accepted} record(s) imported as drafts. Nothing was finalised.`)
      setReport(null); setConfirmPartial(false)
      await loadCtx()
    } catch (e: any) { toast.error(e?.message ?? 'The import failed.') } finally { setBusy(false); setProgress('') }
  }

  async function downloadPrefilled() {
    if (!termId || !level.trim()) { toast.error('Choose the semester and the level first.'); return }
    const { data, error: e } = await supabase.rpc('personal_level_registry', { p_term_id: termId, p_level: level, p_programme: programme || null })
    if (e) { toast.error(e.message); return }
    const list = ((data?.courses ?? []) as RegistryCourse[]).filter(c => c.students.length > 0)
    if (list.length === 0) { toast.error('No students are registered on any course yet. Register students first (step 3).'); return }
    const info = { session: term?.session ?? '', semester: term?.name ?? '', department: ctx?.profile?.department ?? '', programme: programme || (ctx?.profile?.programme ?? ''), level, coordinator: '' }
    await downloadRegisteredTemplate(info, list, lects)
  }

  async function loadSheet() {
    if (!termId || !level.trim()) { toast.error('Choose the semester and the level first.'); return }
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
    if (kind === 'xlsx') await downloadLevelXlsx(sheet); else await downloadLevelPdf(sheet).catch(() => toast.error('The PDF could not be built.'))
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!ctx) return <p className="text-sm text-ink-muted">Loading...</p>
  if (!ctx.enabled) {
    return (
      <div className="max-w-2xl flex flex-col gap-3">
        <h1 className="page-title">Level Coordination &amp; Consolidated Results</h1>
        <p className="page-subtitle">For lecturers who coordinate a whole level: create all the courses of a level at once, import scores from Excel or pasted data for many courses together, and get one consolidated result sheet with GPA and CGPA.</p>
        <p className="text-sm text-ink-muted">This is your own independent workspace. Results here are not official institutional results. Your normal course workflow is not affected.</p>
        <div><button className={btn} onClick={enable}>Turn on level coordination</button></div>
      </div>
    )
  }

  const resTable = tables[resIdx]
  const fieldKeys = Object.keys(FIELD_LABELS)
  const cols = sheet ? courseColumns(sheet) : []
  const toCreate = report ? (report.statuses as Row[]).filter(s => s.status === 'created') : []
  const agg = report?.agg

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div>
        <h1 className="page-title mb-1">Level Coordination &amp; Consolidated Results</h1>
        <p className="page-subtitle">Independent lecturer workspace. Imported scores stay as drafts until you finalise each course. Sheets from here are not official institutional results.</p>
      </div>

      <section className="card p-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-ink-muted">Semester
          <select className="input input-sm" value={termId} onChange={e => { setTermId(e.target.value); setReport(null); setSheet(null); void loadCtx(e.target.value) }}>
            <option value="">Choose</option>
            {(ctx.terms ?? []).map((t: Row) => <option key={t.id} value={t.id}>{t.session} - {t.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">Level
          <input className="input input-sm" list="lc-levels" value={level} onChange={e => setLevel(e.target.value)} placeholder="e.g. 200" />
          <datalist id="lc-levels">{levels.map((l: any) => <option key={String(l)} value={String(l)} />)}</datalist>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">Programme (optional)
          <input className="input input-sm" value={programme} onChange={e => setProgramme(e.target.value)} placeholder={ctx.profile?.programme ?? ''} />
        </label>
        {(ctx.terms ?? []).length === 0 && <p className="text-xs text-amber-700">Create a session and semester first under Sessions.</p>}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">1. Assessment structure for new courses</h2>
        <p className="text-xs text-ink-muted">Set the components your institution uses. It applies only to courses created here. Existing courses keep theirs.</p>
        <div className="flex flex-wrap gap-2">
          {Object.keys(PRESETS).map(k => <button key={k} className={btn2} onClick={() => setComponents(PRESETS[k].map(c => ({ ...c })))}>{k}</button>)}
          <button className={btn2} onClick={() => setComponents([...components, { name: '', max_score: 100, weight: 0 }])}>Add component</button>
        </div>
        {components.map((c, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
            <input className="input input-sm w-36" placeholder="Name" value={c.name} onChange={e => setComponents(components.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
            <label className="text-xs text-ink-muted">Max <input className="input input-sm w-20" value={c.max_score} onChange={e => setComponents(components.map((x, j) => j === i ? { ...x, max_score: e.target.value } : x))} /></label>
            <label className="text-xs text-ink-muted">Weight % <input className="input input-sm w-20" value={c.weight} onChange={e => setComponents(components.map((x, j) => j === i ? { ...x, weight: e.target.value } : x))} /></label>
            <button className="text-xs text-red-600" onClick={() => setComponents(components.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
        <p className={'text-xs ' + (components.length === 0 || Math.abs(weightTotal - 100) < 0.001 ? 'text-ink-muted' : 'text-red-600')}>Weights add up to {weightTotal} (must be 100).</p>
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">2. Quick multi-course entry</h2>
        <div className="overflow-x-auto">
          <table className="text-sm"><thead><tr className="text-left text-xs text-ink-muted"><th className="pr-2">Code</th><th className="pr-2">Title</th><th className="pr-2">Credit units</th><th className="pr-2">Type</th><th className="pr-2">Taught by (blank = me)</th></tr></thead>
            <tbody>{quick.map((c, i) => (
              <tr key={i}>
                <td className="pr-2 py-1"><input className="input input-sm w-28" value={c.code} onChange={e => setQuick(quick.map((x, j) => j === i ? { ...x, code: e.target.value } : x))} /></td>
                <td className="pr-2"><input className="input input-sm w-64" value={c.title} onChange={e => setQuick(quick.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} /></td>
                <td className="pr-2"><input className="input input-sm w-20" value={c.credit_unit} onChange={e => setQuick(quick.map((x, j) => j === i ? { ...x, credit_unit: e.target.value } : x))} /></td>
                <td className="pr-2"><select className="input input-sm" value={c.course_type} onChange={e => setQuick(quick.map((x, j) => j === i ? { ...x, course_type: e.target.value } : x))}><option value="">-</option><option value="compulsory">Compulsory</option><option value="elective">Elective</option></select></td>
                <td className="pr-2"><input className="input input-sm w-44" value={String((c as Row).lecturer ?? '')} onChange={e => setQuick(quick.map((x, j) => j === i ? ({ ...x, lecturer: e.target.value } as any) : x))} placeholder="Lecturer name" /></td>
              </tr>))}</tbody></table>
        </div>
        <div className="flex gap-2"><button className={btn2} onClick={() => setQuick([...quick, blankCourse()])}>Add row</button><button className={btn} disabled={busy} onClick={saveQuick}>Save all courses</button></div>
        {quickRes && <ul className="text-xs list-disc list-inside">{quickRes.map((r, i) => <li key={i} className={r.status === 'error' ? 'text-red-600' : ''}>{r.code}: {r.status} - {r.message}</li>)}</ul>}
        {termId && (ctx.courses ?? []).length > 0 && (
          <div className="text-xs text-ink-muted">Courses in this semester: {(ctx.courses as Row[]).map(c => { const l = lects[String(c.code).split(' ').join('').toUpperCase()]; return `${c.code} (${c.status}${c.level ? ', L' + c.level : ''}, ${l ? (l.mine ? 'mine' : (l.name || 'other lecturer')) : 'mine'})` }).join('; ')}</div>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-ink">Level dashboard</h2>
          {dash && <button className={btn2} onClick={() => void downloadLevelReports(dash, { session: term?.session ?? '', semester: term?.name ?? '', level })}>Download level reports (Excel)</button>}
        </div>
        {!dash ? <p className="text-sm text-ink-muted">Choose the semester and the level to see the dashboard.</p> : (
          <>
            <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
              {[['Students', dash.students], ['Courses', dash.courses + ' (' + dash.courses_finalised + ' finalised)'], ['Registrations', dash.registrations], ['Scores entered', dash.entered + ' of ' + dash.expected], ['Results submitted', dash.submitted], ['Results pending', dash.pending], ['Students with incomplete results', dash.students_incomplete], ['Students with failed courses', dash.students_with_failures]].map(([k, v]) => (
                <div key={String(k)} className="rounded border border-surface-100 p-3"><div className="text-xs text-ink-muted">{k}</div><div className="text-lg font-semibold text-ink">{String(v)}</div></div>))}
            </div>
            <p className="text-xs text-ink-muted">A result counts as submitted when its course is finalised. {Number(dash.pending) > 0 ? 'Results are provisional until every registered course is finalised.' : 'All registered course results are finalised.'}</p>
            <details className="text-sm"><summary className="cursor-pointer font-medium text-ink">Missing results ({(dash.missing ?? []).length})</summary>
              <p className="text-xs text-ink-muted py-1">Registered students with some scores not yet entered. Students not registered for a course never appear here.</p>
              <div className="overflow-x-auto"><table className="text-sm w-full"><thead><tr className="text-left text-xs text-ink-muted"><th className="pr-3">Matric</th><th className="pr-3">Name</th><th className="pr-3">Course</th><th className="pr-3">Type</th><th>Scores missing</th></tr></thead>
                <tbody>{(dash.missing ?? []).slice(0, 200).map((m: Row, i: number) => <tr key={i} className="border-t border-surface-100"><td className="pr-3 py-1">{m.matric}</td><td className="pr-3">{m.name}</td><td className="pr-3">{m.course}</td><td className="pr-3">{m.type}</td><td>{m.missing} of {m.of}</td></tr>)}</tbody></table></div>
            </details>
            <details className="text-sm"><summary className="cursor-pointer font-medium text-ink">Outstanding courses ({(dash.outstanding ?? []).length})</summary>
              <p className="text-xs text-ink-muted py-1">Registrations without a finalised passing result: not yet finalised, or failed.</p>
              <div className="overflow-x-auto"><table className="text-sm w-full"><thead><tr className="text-left text-xs text-ink-muted"><th className="pr-3">Matric</th><th className="pr-3">Name</th><th className="pr-3">Course</th><th className="pr-3">Type</th><th>Reason</th></tr></thead>
                <tbody>{(dash.outstanding ?? []).slice(0, 200).map((m: Row, i: number) => <tr key={i} className="border-t border-surface-100"><td className="pr-3 py-1">{m.matric}</td><td className="pr-3">{m.name}</td><td className="pr-3">{m.course}</td><td className="pr-3">{m.type}</td><td>{m.reason}</td></tr>)}</tbody></table></div>
            </details>
            <details className="text-sm"><summary className="cursor-pointer font-medium text-ink">Course statistics and GPA distribution</summary>
              <div className="overflow-x-auto py-1"><table className="text-sm w-full"><thead><tr className="text-left text-xs text-ink-muted"><th className="pr-3">Code</th><th className="pr-3">Title</th><th className="pr-3">Registered</th><th className="pr-3">Results</th><th className="pr-3">Passed</th><th className="pr-3">Failed</th><th className="pr-3">Pass rate</th><th>Average</th></tr></thead>
                <tbody>{(dash.course_stats ?? []).map((c: Row, i: number) => <tr key={i} className="border-t border-surface-100"><td className="pr-3 py-1">{c.code}</td><td className="pr-3">{c.title}</td><td className="pr-3">{c.registered}</td><td className="pr-3">{c.results}</td><td className="pr-3">{c.passed}</td><td className="pr-3">{c.failed}</td><td className="pr-3">{Number(c.results) > 0 ? Math.round((100 * Number(c.passed)) / Number(c.results)) + '%' : '-'}</td><td>{c.average ?? '-'}</td></tr>)}</tbody></table></div>
              <p className="text-xs text-ink-muted pt-2">Semester GPA distribution (finalised results only)</p>
              <ul className="text-xs">{(dash.gpa_dist ?? []).map((d: Row, i: number) => <li key={i} className="flex items-center gap-2 py-0.5"><span className="w-44">{d.label}</span><span className="h-2 bg-brand-600 rounded" style={{ width: Math.max(2, Number(d.students) * 24) + 'px' }} /><span>{d.students}</span></li>)}</ul>
            </details>
          </>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">Lecturer follow-up</h2>
        <p className="text-xs text-ink-muted">Other lecturers whose courses still have outstanding scores. Copy a ready-written reminder or open it in your email program.</p>
        {(() => {
          const NL = String.fromCharCode(10)
          const groups: Record<string, Row[]> = {}
          for (const r of regCourses) {
            if (r.taught_by_me !== false || r.status === 'finalised') continue
            const left = Math.max(Number(r.expected) - Number(r.entered), 0)
            if (left <= 0 && Number(r.components) > 0) continue
            const k = String(r.lecturer_name || 'Lecturer not set')
            ;(groups[k] = groups[k] ?? []).push(r)
          }
          const names = Object.keys(groups)
          if (names.length === 0) return <p className="text-sm text-ink-muted">No other lecturer has outstanding scores for this level.</p>
          return (
            <ul className="flex flex-col divide-y divide-surface-100 text-sm">
              {names.map(n => {
                const cs = groups[n]
                const lines = cs.map(c => '- ' + c.code + ' ' + c.title + ': ' + (Number(c.components) === 0 ? 'assessment structure not set up' : Math.max(Number(c.expected) - Number(c.entered), 0) + ' of ' + c.expected + ' score(s) outstanding') + ' (' + c.registered + ' registered student(s))')
                const text = 'Dear ' + (n === 'Lecturer not set' ? 'Colleague' : n) + ',' + NL + NL + 'I am coordinating ' + level + ' for ' + (term?.session ?? '') + ' ' + (term?.name ?? '') + '. Please send me the completed score sheet for the following course(s):' + NL + lines.join(NL) + NL + NL + 'Thank you.'
                const subject = 'Outstanding scores: ' + cs.map(c => c.code).join(', ')
                return (
                  <li key={n} className="py-2 flex flex-wrap items-start justify-between gap-2">
                    <span><b>{n}</b><br /><span className="text-xs text-ink-muted">{cs.map(c => c.code + ' (' + (Number(c.components) === 0 ? 'no structure' : Math.max(Number(c.expected) - Number(c.entered), 0) + ' outstanding') + ')').join(', ')}</span></span>
                    <span className="flex gap-2">
                      <button className={btn2} onClick={() => { void navigator.clipboard.writeText(text).then(() => toast.success('Reminder copied')) }}>Copy reminder</button>
                      <a className={btn2} href={'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text)}>Email</a>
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
          <h2 className="font-semibold text-ink">Level course register: all courses registered at this level</h2>
          <button className={btn2} onClick={() => setRegTick(regTick + 1)}>Refresh</button>
        </div>
        <p className="text-xs text-ink-muted">Every course in this semester that belongs to this level or that students at this level are registered for, whoever teaches it. A course appearing here does not make it yours.</p>
        {regCourses.length === 0 ? <p className="text-sm text-ink-muted">Choose the semester and the level to see the course register.</p> : (
          <>
            <p className="text-xs text-ink-muted">{regCourses.length} course(s), {regCourses.reduce((a, r) => a + Number(r.registered), 0)} registration(s), {regCourses.filter(r => r.taught_by_me !== false).length} taught by you.</p>
            <div className="overflow-x-auto">
              <table className="text-sm w-full">
                <thead><tr className="text-left text-xs text-ink-muted"><th className="pr-3">Code</th><th className="pr-3">Title</th><th className="pr-3">Units</th><th className="pr-3">Type</th><th className="pr-3">Lecturer</th><th className="pr-3">Registered</th><th className="pr-3">Scores entered</th><th className="pr-3">Missing</th><th className="pr-3">Progress</th><th className="pr-3">Status</th><th>Last update</th></tr></thead>
                <tbody>{regCourses.map(r => (
                  <tr key={String(r.id)} className="border-t border-surface-100">
                    <td className="pr-3 py-1 font-medium"><a href={'/solo-lecturer/courses/' + r.id} className="hover:underline">{r.code}</a></td>
                    <td className="pr-3">{r.title}</td>
                    <td className="pr-3">{r.credit_unit}</td>
                    <td className="pr-3">{r.course_type || '-'}</td>
                    <td className="pr-3">{r.taught_by_me !== false ? 'Me' : (r.lecturer_name || 'Not set')}</td>
                    <td className="pr-3">{r.registered}</td>
                    <td className="pr-3">{Number(r.components) === 0 ? 'no components' : r.entered + ' of ' + r.expected}</td>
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
        <h2 className="font-semibold text-ink">3. Register students on courses</h2>
        <p className="text-xs text-ink-muted">Scores can only be entered for registered students. Core courses are registered for every active student at this level, and a student who took the same course code before is registered as a carryover. Electives and resits are registered for the students who take them.</p>
        <div><button className={btn} disabled={busy} onClick={registerCore}>Register all core courses for this level</button></div>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">Electives, carryovers and resits: one per line as matric number, course code, type (elective, carryover or resit)
          <textarea className="input font-mono text-xs" rows={4} value={regText} onChange={e => setRegText(e.target.value)} placeholder="CTY/001, MTH102, elective" />
        </label>
        <div><button className={btn2} disabled={busy || !regText.trim()} onClick={registerList}>Register these students</button></div>
        <div className="flex flex-wrap items-center gap-2 border-t border-surface-100 pt-3">
          <button className={btn2} onClick={() => void downloadRegTemplate()}>Download registration template</button>
          <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={onRegFile} className="text-sm" />
          {regPending.length > 0 && <button className={btn} disabled={busy} onClick={async () => { if (await registerRows(regPending)) { setRegPending([]); setRegFile('') } }}>Register {regPending.length} row(s) from {regFile}</button>}
        </div>
        {regMsg && <p className="text-xs text-ink-muted">{regMsg}</p>}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">4. Import scores (new courses can also be created from the file)</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn2} onClick={() => void downloadPrefilled()}>Download score sheets (one sheet per course, filled in from registrations)</button>
          <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={onFile} className="text-sm" />
        </div>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">Or paste from Excel or Google Sheets (include the header row)
          <textarea className="input font-mono text-xs" rows={4} value={pasteText} onChange={e => setPasteText(e.target.value)} />
        </label>
        <div><button className={btn2} onClick={readPaste} disabled={!pasteText.trim()}>Read pasted data</button></div>

        {tables.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-surface-100 pt-3">
            <p className="text-xs text-ink-muted">{fileName}: {tables.map(t => `${t.sheet} (${t.rows.length} rows)`).join(', ')}</p>
            <div className="flex flex-wrap gap-3 text-xs text-ink-muted">
              <label>Results sheet <select className="input input-sm" value={resIdx} onChange={e => changeResSheet(Number(e.target.value))}><option value={-1}>None</option>{tables.map((t, i) => <option key={i} value={i}>{t.sheet}</option>)}</select></label>
              <label>Course catalogue sheet <select className="input input-sm" value={catIdx} onChange={e => { setCatIdx(Number(e.target.value)); setReport(null) }}><option value={-1}>None</option>{tables.map((t, i) => <option key={i} value={i}>{t.sheet}</option>)}</select></label>
            </div>
            <label className="flex flex-col gap-1 text-xs text-ink-muted max-w-md">This file is for one course only (use this when the file has no course code column)
              <select className="input input-sm" value={singleCourse} onChange={e => { setSingleCourse(e.target.value); setReport(null) }}>
                <option value="">No, the file has a course code column</option>
                {((ctx.courses ?? []) as Row[]).map(c => <option key={String(c.id ?? c.code)} value={String(c.code)}>{String(c.code)} {String(c.title ?? '')}</option>)}
              </select>
            </label>
            {resTable && (
              <div className="grid gap-2 md:grid-cols-3">
                {fieldKeys.map(f => (
                  <label key={f} className="flex flex-col gap-1 text-xs text-ink-muted">{FIELD_LABELS[f]}
                    <select className="input input-sm" value={mapping[f] ?? ''} onChange={e => { setMapping({ ...mapping, [f]: e.target.value }); setReport(null) }}><option value="">Not in my sheet</option>{resTable.headers.filter(Boolean).map(h => <option key={h} value={h}>{h}</option>)}</select>
                  </label>))}
                {withExtras(components, resTable).filter(c => c.name.trim()).map(c => (
                  <label key={c.name} className="flex flex-col gap-1 text-xs text-ink-muted">Score: {c.name}
                    <select className="input input-sm" value={mapping['comp:' + c.name] ?? ''} onChange={e => { setMapping({ ...mapping, ['comp:' + c.name]: e.target.value }); setReport(null) }}><option value="">Not in my sheet</option>{resTable.headers.filter(Boolean).map(h => <option key={h} value={h}>{h}</option>)}</select>
                  </label>))}
              </div>
            )}
            <div className="flex items-center gap-2"><button className={btn} disabled={busy} onClick={check}>Check import</button>{progress && <span className="text-xs text-ink-faint">{progress}</span>}</div>
          </div>
        )}

        {report && agg && (
          <div className="flex flex-col gap-2 border-t border-surface-100 pt-3">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-center text-xs">
              {[['Courses', report.info.size], ['Students', report.students], ['Records', report.built.rows.length], ['Accepted', agg.accepted], ['Rejected', agg.rejected + report.built.problems.length],
                ['Duplicates', agg.duplicates], ['New scores', agg.new_scores], ['Changed scores', agg.updated_scores], ['Unchanged', agg.unchanged_scores], ['Missing scores', agg.incomplete_records],
                ['New enrolments', agg.new_enrolments], ['Warnings', agg.warnings], ['Waiting for course', report.waiting]].map(([k, v]) => (
                <div key={String(k)} className="rounded border border-surface-200 p-2"><div className="text-base font-semibold">{String(v)}</div><div className="text-ink-muted">{String(k)}</div></div>))}
            </div>
            {toCreate.length > 0 && (
              <div className="text-sm rounded bg-amber-50 p-2">{toCreate.length} course(s) do not exist yet: {toCreate.map(s => s.code).join(', ')}. Their rows are waiting.
                <button className={btn + ' ml-2'} disabled={busy} onClick={createMissing}>Create these courses</button></div>)}
            {agg.unknown.length > 0 && (
              <div className="text-sm rounded bg-amber-50 p-2">{agg.unknown.length} student(s) are not on your class list: {agg.unknown.slice(0, 8).map((u: Row) => u.matric).join(', ')}{agg.unknown.length > 8 ? '...' : ''}.
                Correct the numbers in your sheet, or add them to your class list if they are genuine.
                <button className={btn2 + ' ml-2'} disabled={busy} onClick={addUnknown}>Add them to my class list</button></div>)}
            {(agg.unreg ?? []).length > 0 && (
              <div className="text-sm rounded bg-amber-50 p-2">{agg.unreg.length} student-course pair(s) are not registered, so their scores were not accepted. Register them as:
                {['core', 'elective', 'carryover', 'resit'].map(k => <button key={k} className={btn2 + ' ml-2'} disabled={busy} onClick={() => void registerUnregistered(k)}>{k[0].toUpperCase() + k.slice(1)}</button>)}</div>)}
            {report.issues.length > 0 && (
              <div>
                <button className={btn2} onClick={() => void downloadErrorReport(report.issues)}>Download error report ({report.issues.length})</button>
                <ul className="mt-2 text-xs max-h-48 overflow-y-auto list-disc list-inside">
                  {report.issues.slice(0, 60).map((i: Row, k: number) => <li key={k} className={i.severity === 'error' ? 'text-red-600' : i.severity === 'warning' ? 'text-amber-700' : 'text-ink-muted'}>Row {show(i.row)} {i.matric} {i.course}: {i.message}</li>)}
                </ul>
              </div>)}
            <div className="flex flex-wrap items-center gap-3">
              {(agg.rejected > 0 || report.built.problems.some((p: Row) => !p.message.startsWith('Duplicate'))) && (
                <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={confirmPartial} onChange={e => setConfirmPartial(e.target.checked)} /> Import only the valid rows and leave the rejected ones out</label>)}
              <button className={btn} disabled={busy || agg.accepted === 0 || (agg.rejected > 0 && !confirmPartial)} onClick={apply}>Import {agg.accepted} valid record(s) as drafts</button>
            </div>
            <p className="text-xs text-ink-muted">Imported scores are saved as drafts. Finalise each course yourself when you have reviewed it. Changed scores are recorded in the score history.</p>
          </div>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">5. Consolidated level result sheet</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} disabled={busy} onClick={loadSheet}>Show consolidated sheet</button>
          {sheet && <><button className={btn2} onClick={() => void exportAs('xlsx')}>Download Excel</button><button className={btn2} onClick={() => void exportAs('pdf')}>Download PDF</button></>}
          {sheet && <LevelReportButtons sheet={sheet} beforeExport={async () => { const g = await supabase.rpc('personal_level_export_gate', { p_term_id: termId }); if (g.error) { toast.error(g.error.message); return false } return true }} />}
          <Link href="/solo-lecturer/billing" className="text-xs underline text-ink-muted">Exports need a paid term once you pass the free student limit</Link>
        </div>
        {sheet && (
          <>
            {!paid && totalStudents > sheet.students.length && (
              <div className="rounded border border-brand-200 bg-brand-50 px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
                <span>Preview: showing the first {sheet.students.length} of {totalStudents} students. Subscribe to view and export the whole level.</span>
                <Link href="/solo-lecturer/billing" className="btn-primary btn btn-sm">View all {totalStudents} students</Link>
              </div>
            )}
            <p className="text-xs text-ink-muted">{String(sheet.meta.label)} | {sheet.meta.session} {sheet.meta.term} | Level {sheet.meta.level} | {sheet.meta.student_count} student(s), {sheet.meta.provisional_count} not final{sheet.meta.truncated ? ' (first 500 shown)' : ''}</p>
            <div className="overflow-x-auto">
              <table className="text-xs w-full">
                <thead><tr className="text-left text-ink-muted border-b border-surface-100"><th className="px-2 py-2">Student</th>{cols.map(c => <th key={c.key} className="px-2 py-2" title={c.name}>{c.code || c.name}{c.unit ? ` (${c.unit})` : ''}</th>)}<th className="px-2 py-2">GPA</th><th className="px-2 py-2">CGPA</th><th className="px-2 py-2">Status</th></tr></thead>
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
                          <table className="text-xs mb-2"><thead><tr className="text-left text-ink-muted"><th className="pr-4">Course</th><th className="pr-4">Units</th><th className="pr-4">Score</th><th className="pr-4">Grade</th><th>Grade point</th></tr></thead>
                            <tbody>
                              {(s.courses ?? []).map((c: Row, i: number) => <tr key={i}><td className="pr-4">{c.code} {c.name}</td><td className="pr-4">{show(c.credit_unit)}</td><td className="pr-4">{show(c.total_score)}</td><td className="pr-4">{show(c.grade_letter)}</td><td>{show(c.grade_points)}</td></tr>)}
                              {(s.unapproved ?? []).map((c: Row, i: number) => <tr key={'u' + i} className="text-amber-700"><td className="pr-4">{c.code} {c.name}</td><td className="pr-4">{show(c.credit_unit)}</td><td colSpan={3}>{STAGE_LABEL[c.stage] ?? c.stage}</td></tr>)}
                            </tbody></table>
                          {(s.outstanding ?? []).length > 0 && <p className="text-red-700">Outstanding: {(s.outstanding as Row[]).map(o => o.code).join(', ')}</p>}
                          {s.cumulative?.mixed_scales && <p className="text-amber-700">CGPA is not shown because this student has results on different grading scales.</p>}
                        </td></tr>)}
                    </Fragment>))}
                  {sheet.students.length === 0 && <tr><td colSpan={cols.length + 4} className="px-3 py-6 text-center text-ink-faint">No students found for this level.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
