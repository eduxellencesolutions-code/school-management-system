import { parseCsv } from '@/lib/personal/csv'

export interface Component { name: string; max_score: number | string; weight: number | string }
export interface ParsedTable { sheet: string; headers: string[]; rows: string[][] }
export interface ImportRow { matric: string; name: string; course_code: string; course_title: string; credit_unit: string; scores: Record<string, string>; row: number }
export interface CourseInfo { code: string; title: string; credit_unit: string; course_type: string }

export const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

export const FIELD_LABELS: Record<string, string> = {
  matric: 'Matriculation number', name: 'Student name', course_code: 'Course code', course_title: 'Course title (optional)', credit_unit: 'Credit units (optional)',
}
const ALIASES: Record<string, string[]> = {
  matric: ['matricnumber', 'matricno', 'matric', 'matriculationnumber', 'matriculationno', 'regno', 'registrationnumber', 'studentid', 'studentnumber', 'studentno'],
  name: ['studentname', 'fullname', 'name', 'student', 'nameofstudent'],
  course_code: ['coursecode', 'code', 'course', 'subjectcode'],
  course_title: ['coursetitle', 'title', 'coursename', 'subject'],
  credit_unit: ['creditunits', 'creditunit', 'credits', 'credit', 'units', 'unit', 'cu'],
}

export function autoMap(headers: string[], components: Component[]): Record<string, string> {
  const out: Record<string, string> = {}
  const used = new Set<string>()
  for (const [field, al] of Object.entries(ALIASES)) {
    const h = headers.find(x => x && al.includes(norm(x)) && !used.has(x))
    if (h) { out[field] = h; used.add(h) }
  }
  for (const c of components) {
    if (!c.name.trim()) continue
    const h = headers.find(x => x && norm(x) === norm(c.name) && !used.has(x))
    if (h) { out['comp:' + c.name] = h; used.add(h) }
  }
  return out
}

function toTable(sheet: string, aoa: any[][]): ParsedTable {
  const rows = aoa.map(r => r.map(c => String(c ?? '').trim())).filter(r => r.some(c => c !== ''))
  if (rows.length === 0) return { sheet, headers: [], rows: [] }
  return { sheet, headers: rows[0], rows: rows.slice(1) }
}

export function parsePasted(text: string, sheet = 'Pasted data'): ParsedTable {
  const p = parseCsv(text)
  return { sheet, headers: p.headers, rows: p.rows.map(r => p.headers.map(h => r[h] ?? '')) }
}

export async function readWorkbook(file: File): Promise<ParsedTable[]> {
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) return [parsePasted(await file.text(), 'File')]
  const XLSX = await import('xlsx')
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' })
  return wb.SheetNames.map(n => toTable(n, XLSX.utils.sheet_to_json<any[]>(wb.Sheets[n], { header: 1, raw: false, defval: '' }) as any[][]))
}

export function buildRows(table: ParsedTable, mapping: Record<string, string>, components: Component[]): { rows: ImportRow[]; problems: { row: number; message: string }[] } {
  const col = (f: string) => (mapping[f] ? table.headers.indexOf(mapping[f]) : -1)
  const iM = col('matric'), iN = col('name'), iC = col('course_code'), iT = col('course_title'), iU = col('credit_unit')
  const comps = components.filter(c => c.name.trim()).map(c => ({ name: c.name.trim(), idx: col('comp:' + c.name) }))
  const rows: ImportRow[] = []
  const problems: { row: number; message: string }[] = []
  const seen = new Map<string, string>()
  table.rows.forEach((r, k) => {
    const rowNo = k + 2
    const get = (i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '')
    const matric = get(iM), code = get(iC).toUpperCase().replace(/\s+/g, ' ')
    if (!matric && !code && r.every(c => String(c).trim() === '')) return
    if (!matric) { problems.push({ row: rowNo, message: 'Missing matriculation number.' }); return }
    if (!code) { problems.push({ row: rowNo, message: 'Missing course code.' }); return }
    const scores: Record<string, string> = {}
    comps.forEach(c => { scores[c.name] = c.idx >= 0 ? get(c.idx) : '' })
    const key = matric.toLowerCase() + '|' + code
    const sig = JSON.stringify(scores)
    if (seen.has(key)) {
      problems.push({ row: rowNo, message: seen.get(key) === sig ? 'Duplicate row ignored: same student, course and scores appear earlier.' : 'Conflicting duplicate: this student and course appear earlier with different scores.' })
      return
    }
    seen.set(key, sig)
    rows.push({ matric, name: get(iN), course_code: code, course_title: get(iT), credit_unit: get(iU), scores, row: rowNo })
  })
  return { rows, problems }
}

export function extractCatalogue(table: ParsedTable): CourseInfo[] {
  const find = (al: string[]) => table.headers.findIndex(h => h && al.includes(norm(h)))
  const iC = find(ALIASES.course_code), iT = find(ALIASES.course_title), iU = find(ALIASES.credit_unit), iK = find(['coursetype', 'type', 'category'])
  if (iC < 0) return []
  return table.rows.map(r => ({
    code: String(r[iC] ?? '').trim().toUpperCase(), title: iT >= 0 ? String(r[iT] ?? '').trim() : '', credit_unit: iU >= 0 ? String(r[iU] ?? '').trim() : '',
    course_type: iK >= 0 ? String(r[iK] ?? '').trim() : '',
  })).filter(c => c.code)
}

export function courseInfoFrom(rows: ImportRow[], catalogue: CourseInfo[]): Map<string, CourseInfo> {
  const m = new Map<string, CourseInfo>()
  for (const c of catalogue) m.set(c.code, c)
  for (const r of rows) {
    const cur = m.get(r.course_code) ?? { code: r.course_code, title: '', credit_unit: '', course_type: '' }
    m.set(r.course_code, { ...cur, title: cur.title || r.course_title, credit_unit: cur.credit_unit || r.credit_unit })
  }
  return m
}

export async function downloadTemplate(info: { session: string; semester: string; department: string; programme: string; level: string; coordinator: string }, components: Component[],
  prefill?: { courses: CourseInfo[]; students: { matric: string; name: string }[] }): Promise<void> {
  const XLSX = await import('xlsx')
  const comps = components.filter(c => c.name.trim())
  const resultRows: string[][] = []
  const pCourses = prefill?.courses ?? []
  const pStudents = prefill?.students ?? []
  if (pCourses.length > 0) {
    for (const c of pCourses) for (const s of pStudents) { if (resultRows.length < 20000) resultRows.push([s.matric, s.name, c.code, c.title, c.credit_unit, ...comps.map(() => '')]) }
  } else {
    for (const s of pStudents) resultRows.push([s.matric, s.name, '', '', '', ...comps.map(() => '')])
  }
  const wb = XLSX.utils.book_new()
  const instructions = [
    ['Level Coordinator import template'],
    [''],
    ['1. Fill in Course Catalogue (optional): one row per course with code, title, credit units and type.'],
    ['2. Fill in Results: one row per student and course. Keep the column headings exactly as they are.'],
    ['3. Matriculation numbers must match your class list. Unknown students are reported, never created silently.'],
    ['4. Score columns follow your assessment structure: ' + (comps.length ? comps.map(c => `${c.name} (max ${c.max_score}, weight ${c.weight}%)`).join('; ') : 'set it on the page before downloading')],
    ['5. Leave a score blank if it is not yet available. Total, grade and grade points are calculated by Eduxellence, so do not enter them.'],
    ['6. Scores above the maximum are rejected. Finalised courses cannot be changed by upload.'],
    ['7. Upload the workbook on the Level Coordination page, review the preview, then confirm the import.'],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(instructions), 'Instructions')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Field', 'Value'], ['Academic session', info.session], ['Semester', info.semester], ['Department', info.department], ['Programme', info.programme], ['Level', info.level], ['Coordinator', info.coordinator],
  ]), 'Level Information')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Course Code', 'Course Title', 'Credit Units', 'Course Type'], ...pCourses.map(c => [c.code, c.title, c.credit_unit, c.course_type])]), 'Course Catalogue')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Matric Number', 'Student Name', 'Course Code', 'Course Title', 'Credit Units', ...comps.map(c => c.name)], ...resultRows]), 'Results')
  XLSX.writeFile(wb, 'Level_Coordinator_Template.xlsx')
}

export async function downloadErrorReport(issues: any[]): Promise<void> {
  const XLSX = await import('xlsx')
  const aoa = [['Row', 'Matric number', 'Course', 'Type', 'Message'], ...issues.map(i => [i.row ?? '', i.matric ?? '', i.course ?? '', i.severity ?? '', i.message ?? ''])]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Import issues')
  XLSX.writeFile(wb, 'Import_error_report.xlsx')
}
