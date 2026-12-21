'use client'
// FILE: src/app/(dashboard)/courses/import/page.tsx
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Papa from 'papaparse'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const FIELDS = ['cohort', 'course_code', 'course_title', 'credit_unit', 'classification', 'instructor', 'prerequisite', 'description'] as const
const ALIASES: Record<string, string[]> = {
  cohort: ['cohort', 'class', 'group'],
  course_code: ['course_code', 'code', 'coursecode'],
  course_title: ['course_title', 'title', 'name', 'coursetitle', 'course_name'],
  credit_unit: ['credit_unit', 'credit_units', 'credits', 'cu', 'unit', 'units'],
  classification: ['classification', 'course_type', 'type', 'category'],
  instructor: ['instructor', 'lecturer', 'teacher'],
  prerequisite: ['prerequisite', 'prereq'],
  description: ['description', 'notes'],
}
const norm = (h: string) => h.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
const HEADER: Record<string, string> = {}
for (const f of FIELDS) for (const a of ALIASES[f]) HEADER[a] = f
const TEMPLATE = Papa.unparse({ fields: [...FIELDS], data: [['2026 Fictional Intake', 'FIC 101', 'Introduction to Fictional Studies', '3', 'compulsory', '', '', ''], ['2026 Fictional Intake', 'FIC 102', 'Fictional Methods', '2', 'elective', '', 'FIC 101', '']] }) + '\n'
const STATUS: Record<string, { text: string; cls: string }> = {
  create: { text: 'Will be created', cls: 'bg-green-50 text-green-700' },
  skip_existing: { text: 'Already exists', cls: 'bg-surface-100 text-ink-muted' },
  error: { text: 'Error', cls: 'bg-red-50 text-red-700' },
}
const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
}

export default function CourseOfferingImportPage() {
  const [supabase] = useState(() => createClient())
  const [rows, setRows] = useState<Row[]>([])
  const [fileName, setFileName] = useState('')
  const [problems, setProblems] = useState<string[]>([])
  const [result, setResult] = useState<Row | null>(null)
  const [partial, setPartial] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [history, setHistory] = useState<Row[]>([])

  const loadHistory = useCallback(async () => {
    const { data } = await supabase.rpc('get_offering_import_history')
    setHistory((data as Row[]) ?? [])
  }, [supabase])
  useEffect(() => { loadHistory() }, [loadHistory])

  async function onFile(file: File | undefined) {
    setResult(null); setMsg(null); setProblems([]); setRows([])
    if (!file) return
    setFileName(file.name)
    let records: Record<string, unknown>[] = []
    const lower = file.name.toLowerCase()
    if (lower.endsWith('.csv')) {
      const buf = await file.arrayBuffer()
      let text: string
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { text = new TextDecoder('windows-1252').decode(buf) }
      records = Papa.parse<Record<string, unknown>>(text, { header: true, skipEmptyLines: 'greedy' }).data
    } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      const XLSX = await import('xlsx')
      const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' })
      records = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false })
    } else { setProblems(['Upload a .csv, .xlsx or .xls file']); return }
    if (records.length === 0) { setProblems(['The file has no data rows']); return }
    if (records.length > 5000) { setProblems(['Maximum 5,000 rows per file. Split the file.']); return }
    const map: Record<string, string> = {}
    for (const h of Object.keys(records[0])) { const f = HEADER[norm(h)]; if (f) map[h] = f }
    const have = new Set(Object.values(map))
    const missing = ['cohort', 'course_code', 'course_title', 'credit_unit', 'classification'].filter((f) => !have.has(f))
    if (missing.length) { setProblems(missing.map((f) => `Missing column "${f}". Download the template to see the layout.`)); return }
    const parsed = records.map((rec, i) => {
      const row: Row = { _row: i + 2 }
      for (const [h, f] of Object.entries(map)) { const v = String(rec[h] ?? '').trim(); if (v) row[f] = v }
      return row
    })
    setRows(parsed)
    await run(parsed, true, false, file.name)
  }

  async function run(r: Row[], dry: boolean, part: boolean, name: string) {
    setBusy(true); setMsg(null)
    const { data, error } = await supabase.rpc('import_course_offerings', { p_rows: r, p_filename: name, p_dry_run: dry, p_partial: part })
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setResult(data as Row)
    if (!dry) {
      setMsg((data as Row).imported ? { ok: true, text: `Imported ${(data as Row).will_create} offering(s).` } : { ok: false, text: 'Nothing was imported because the file has errors. Fix them, or import only the valid rows.' })
      loadHistory()
    }
  }

  function errorCsv() {
    const bad = (result?.rows as Row[]).filter((x) => x.status === 'error')
    download('course-offering-import-errors.csv', Papa.unparse(bad.map((x) => ({ file_row: x.row, course_code: x.code, problems: (x.messages as string[]).join('; ') }))))
  }

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">Import course offerings</h1>
        <p className="page-subtitle">Add courses to cohorts with credit units and a compulsory, elective or core classification. Each offering gets the same default CA (30) and Exam (70) assessment as the Add a Course form, and is linked to the catalogue course with the same code when one exists. Existing offerings are never overwritten. Back to <Link href="/courses" className="underline">Courses</Link>.</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}

      <section className="card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap gap-3 items-center">
          <button className="rounded border border-surface-200 text-sm px-3 py-1.5" onClick={() => download('course-offerings-template.csv', TEMPLATE)}>Download template</button>
          <label className="text-sm text-ink">Choose a file (.csv, .xlsx)
            <input type="file" accept=".csv,.xlsx,.xls" className="block text-sm mt-1" onChange={(e) => onFile(e.target.files?.[0])} /></label>
        </div>
        <p className="text-xs text-ink-muted">Cohort is the exact cohort name. Classification is compulsory, elective or core. Instructor is a staff email or exact name (optional). One prerequisite per offering, by course code within the same cohort. For catalogue-level prerequisites use the catalogue import.</p>
        {problems.map((p) => <p key={p} className="text-sm text-red-700">{p}</p>)}
      </section>

      {result && (
        <section className="card p-5 flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink">{result.dry_run ? 'Preview' : 'Result'} for {fileName}</h2>
          <p className="text-sm text-ink">{result.will_create} to create, {result.skipped_existing} already exist, <span className={result.errors > 0 ? 'text-red-700 font-medium' : ''}>{result.errors} with errors</span>.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Row-by-row validation of the uploaded file</caption>
              <thead><tr><th scope="col" className="text-left text-xs px-2 py-1">Row</th><th scope="col" className="text-left text-xs px-2 py-1">Code</th><th scope="col" className="text-left text-xs px-2 py-1">Result</th><th scope="col" className="text-left text-xs px-2 py-1">Details</th></tr></thead>
              <tbody>
                {(result.rows as Row[]).slice(0, 500).map((x) => {
                  const s = STATUS[x.status] ?? STATUS.error
                  return (<tr key={x.row} className="border-t border-surface-100"><td className="px-2 py-1">{x.row}</td><td className="px-2 py-1">{x.code}</td>
                    <td className="px-2 py-1"><span className={`text-xs rounded-full px-2 py-0.5 ${s.cls}`}>{s.text}</span></td><td className="px-2 py-1 text-ink-muted">{(x.messages as string[]).join('; ')}</td></tr>)
                })}
              </tbody>
            </table>
          </div>
          {(result.rows as Row[]).length > 500 && <p className="text-xs text-ink-muted">Showing the first 500 rows. Download the error report for the full list.</p>}
          {result.dry_run && (
            <div className="flex flex-wrap items-center gap-3">
              {result.errors > 0 && <button className="rounded border border-surface-200 text-sm px-3 py-1.5" onClick={errorCsv}>Download error report</button>}
              {result.errors > 0 && <label className="text-sm text-ink flex items-center gap-2"><input type="checkbox" checked={partial} onChange={(e) => setPartial(e.target.checked)} /> Import only the valid rows</label>}
              <button className={btn} disabled={busy || result.will_create === 0 || (result.errors > 0 && !partial)} onClick={() => run(rows, false, partial, fileName)}>Import {result.will_create} offering(s)</button>
            </div>
          )}
        </section>
      )}

      <section className="card p-5 flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-ink">Import history</h2>
        {history.length === 0 && <p className="text-sm text-ink-muted">No imports yet.</p>}
        {history.map((h) => <p key={h.id} className="text-sm text-ink-muted">{new Date(h.created_at).toLocaleString()} - {h.filename ?? 'file'}: {h.created_count} created, {h.skipped_count} existing, {h.error_count} with errors</p>)}
      </section>
    </div>
  )
}
