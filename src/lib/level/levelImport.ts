import { parseCsv } from '@/lib/personal/csv'

export interface Component { name: string; max_score: number | string; weight: number | string }
export interface ParsedTable { sheet: string; headers: string[]; rows: string[][]; componentNames?: string[] }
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


export interface RegistryCourse {
  code: string; title: string; credit_unit: number | string | null; course_type: string | null; status: string
  components: { name: string; max_score: number | string; weight: number | string }[]
  students: { matric: string; name: string; reg_type: string; attempt_no: number }[]
}

const FIXED_NORM = new Set([...ALIASES.matric, ...ALIASES.name, ...ALIASES.course_code, ...ALIASES.course_title, ...ALIASES.credit_unit, 'registrationtype', 'regtype', 'attempt', 'attemptnumber', 'type'])

export function mergeCourseSheets(list: ParsedTable[]): ParsedTable[] {
  const hasKey = (t: ParsedTable) => { const h = t.headers.map(norm); return h.some(x => ALIASES.matric.includes(x)) && h.some(x => ALIASES.course_code.includes(x)) }
  const idx = list.map((t, i) => (hasKey(t) && t.rows.length > 0 ? i : -1)).filter(i => i >= 0)
  if (idx.length < 2) return list
  const headers: string[] = []
  for (const i of idx) for (const h of list[idx.includes(i) ? i : 0].headers) if (h && !headers.includes(h)) headers.push(h)
  const rows: string[][] = []
  for (const i of idx) {
    const t = list[i]
    for (const r of t.rows) rows.push(headers.map(h => { const k = t.headers.indexOf(h); return k >= 0 ? String(r[k] ?? '') : '' }))
  }
  const merged: ParsedTable = { sheet: 'All course scores', headers, rows, componentNames: headers.filter(h => !FIXED_NORM.has(norm(h))) }
  return [merged, ...list.filter((_, i) => !idx.includes(i))]
}

export function withExtras(components: Component[], t?: ParsedTable): Component[] {
  const names = t?.componentNames ?? []
  if (names.length === 0) return components
  const have = new Set(components.map(c => String(c.name).trim().toLowerCase()))
  return [...components, ...names.filter(n => !have.has(n.trim().toLowerCase())).map(n => ({ name: n, max_score: 0, weight: 0 }))]
}

export async function downloadRegisteredTemplate(info: { session: string; semester: string; department: string; programme: string; level: string; coordinator: string }, courses: RegistryCourse[], lecturers: Record<string, { mine: boolean; name: string }> = {}): Promise<void> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const sized = (ws: any, widths: number[]) => { ws['!cols'] = widths.map(w => ({ wch: w })); return ws }
  const typeLabel = (t: string) => (t === 'core' ? 'Core' : t === 'elective' ? 'Elective' : t === 'carryover' ? 'Carryover' : t === 'resit' ? 'Resit' : t)
  const open = courses.filter(c => c.status !== 'finalised')
  const instructions = [
    ['Score entry workbook for ' + (info.level ? 'level ' + info.level : 'your level') + ' - ' + info.session + ' ' + info.semester],
    [''],
    ['1. There is one sheet per course. Each sheet lists only the students registered for that course, including electives, carryovers and resits.'],
    ['2. Do not change the Matric Number, Student Name, Course Code, Course Title, Credit Units, Registration Type or Attempt columns.'],
    ['3. Enter scores only in the score columns on the right. The Assessment Structure sheet shows each course maximum and weight.'],
    ['4. Leave a score blank if it is not yet available. Total, grade and grade points are calculated by Eduxellence, so do not enter them.'],
    ['5. Scores above the maximum are rejected. Finalised courses are not included and cannot be changed by upload.'],
    ['6. A student who is not registered for a course is rejected. To add or remove a student, change the registration in the app and download the workbook again.'],
    ['7. Upload the whole workbook on the Level Coordination page, review the preview, then confirm the import.'],
    ['8. The Course Overview sheet shows which courses you teach and which are taught by other lecturers. Send each lecturer only their own course sheet.'],
  ]
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(instructions), [150]), 'Instructions')
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet([
    ['Field', 'Value'], ['Academic session', info.session], ['Semester', info.semester], ['Department', info.department], ['Programme', info.programme], ['Level', info.level], ['Coordinator', info.coordinator],
  ]), [22, 40]), 'Level Information')
  const lec = (code: string) => lecturers[code.split(' ').join('').toUpperCase()]
  const isMine = (code: string) => { const l = lec(code); return !l || l.mine }
  const overview: (string | number)[][] = [['Section', 'Course Code', 'Course Title', 'Credit Units', 'Taught By', 'Registered Students', 'Sheet in this workbook']]
  const sorted = [...courses].sort((a, b) => Number(isMine(b.code)) - Number(isMine(a.code)) || a.code.localeCompare(b.code))
  for (const c of sorted) overview.push([isMine(c.code) ? "Coordinator's Teaching Courses" : "Other Lecturers' Courses", c.code, c.title ?? '', c.credit_unit ?? '', isMine(c.code) ? 'Me' : (lec(c.code)?.name || 'Not set'), c.students.length, c.status === 'finalised' ? 'Finalised, not included' : 'Yes'])
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(overview), [32, 14, 36, 12, 26, 20, 24]), 'Course Overview')
  const structure: (string | number)[][] = [['Course Code', 'Component', 'Maximum Score', 'Weight %']]
  for (const c of open) for (const k of c.components) structure.push([c.code, k.name, Number(k.max_score), Number(k.weight)])
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(structure), [14, 24, 16, 12]), 'Assessment Structure')
  const used = new Set<string>(['Instructions', 'Level Information', 'Course Overview', 'Assessment Structure'])
  for (const c of [...open].sort((a, b) => Number(isMine(b.code)) - Number(isMine(a.code)))) {
    let name = c.code.replace(/[\\/?*\[\]:]/g, '').slice(0, 31) || 'Course'
    let n = 2
    while (used.has(name)) name = (c.code.replace(/[\\/?*\[\]:]/g, '').slice(0, 28) || 'Course') + ' ' + n++
    used.add(name)
    const head = ['Matric Number', 'Student Name', 'Course Code', 'Course Title', 'Credit Units', 'Registration Type', 'Attempt', ...c.components.map(k => k.name)]
    const body = c.students.map(s => [s.matric, s.name, c.code, c.title ?? '', c.credit_unit ?? '', typeLabel(s.reg_type), s.attempt_no, ...c.components.map(() => '')])
    XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet([head, ...body]), [18, 30, 12, 30, 12, 18, 9, ...c.components.map(() => 12)]), name)
  }
  XLSX.writeFile(wb, 'Level_Score_Sheets.xlsx')
}


export interface RegRow { matric: string; course_code: string; reg_type: string }

export async function downloadRegistrationTemplate(info: { session: string; semester: string; level: string }, courses: { code: string; title: string; type: string; level: string }[], students: { matric: string; name: string; level: string }[]): Promise<void> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const sized = (ws: any, widths: number[]) => { ws['!cols'] = widths.map(w => ({ wch: w })); return ws }
  const instructions = [
    ['Registration template - ' + info.session + ' ' + info.semester + (info.level ? ' - level ' + info.level : '')],
    [''],
    ['1. Use the Registrations sheet. Add one row for each student and course the student is registering for.'],
    ['2. Enter the matric number, the course code and the Registration Type: Elective, Carryover or Resit.'],
    ['3. Core courses do not need to be listed. Use the Register all core courses button in the app for those.'],
    ['4. Look up matric numbers on the Students sheet and course codes on the Courses sheet. They must match exactly.'],
    ['5. Rows with a blank Registration Type are ignored. A student already registered for a course is skipped.'],
    ['6. Students must already be on your class list, and the courses must already exist in this semester.'],
    ['7. Upload the file in step 3 of the Level Coordination page, then press the Register button.'],
  ]
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(instructions), [130]), 'Instructions')
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet([['Matric Number', 'Student Name', 'Course Code', 'Registration Type']]), [20, 32, 14, 20]), 'Registrations')
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet([['Course Code', 'Course Title', 'Course Type', 'Level'], ...courses.map(c => [c.code, c.title, c.type, c.level])]), [14, 36, 14, 10]), 'Courses')
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet([['Matric Number', 'Student Name', 'Level'], ...students.map(s => [s.matric, s.name, s.level])]), [20, 32, 10]), 'Students')
  XLSX.writeFile(wb, 'Registration_Template.xlsx')
}

export function parseRegistrations(tables: ParsedTable[]): { rows: RegRow[]; error?: string } {
  const ok = (t: ParsedTable) => { const h = t.headers.map(norm); return h.some(x => ALIASES.matric.includes(x)) && h.some(x => ALIASES.course_code.includes(x)) && t.rows.length > 0 }
  const tb = tables.find(t => /registration/i.test(t.sheet) && ok(t)) ?? tables.find(ok)
  if (!tb) return { rows: [], error: 'No sheet with Matric Number and Course Code columns and at least one row was found.' }
  const h = tb.headers.map(norm)
  const iM = h.findIndex(x => ALIASES.matric.includes(x))
  const iC = h.findIndex(x => ALIASES.course_code.includes(x))
  const iT = h.findIndex(x => ['registrationtype', 'regtype', 'type'].includes(x))
  if (iT < 0) return { rows: [], error: 'The sheet has no Registration Type column.' }
  const rows: RegRow[] = []
  for (const r of tb.rows) {
    const matric = String(r[iM] ?? '').trim(), code = String(r[iC] ?? '').trim().toUpperCase(), type = String(r[iT] ?? '').trim()
    if (!matric || !code || !type) continue
    rows.push({ matric, course_code: code, reg_type: type })
  }
  if (rows.length === 0) return { rows: [], error: 'No rows with a Registration Type were found. Fill the Registration Type column with Elective, Carryover or Resit.' }
  return { rows }
}


export async function downloadLevelReports(dash: any, info: { session: string; semester: string; level: string }): Promise<void> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const sized = (ws: any, widths: number[]) => { ws['!cols'] = widths.map(w => ({ wch: w })); return ws }
  const provisional = Number(dash.pending) > 0
  const label = provisional ? 'PROVISIONAL: some course results are not finalised' : 'FINAL: all registered course results are finalised'
  const summary: (string | number)[][] = [
    ['Level report - ' + info.session + ' ' + info.semester + ' - level ' + info.level], [label], [''], ['Measure', 'Value'],
    ['Students', Number(dash.students)], ['Courses', Number(dash.courses)], ['Courses finalised', Number(dash.courses_finalised)],
    ['Registrations', Number(dash.registrations)], ['Scores entered', Number(dash.entered)], ['Scores expected', Number(dash.expected)],
    ['Results submitted', Number(dash.submitted)], ['Results pending', Number(dash.pending)],
    ['Students with incomplete results', Number(dash.students_incomplete)], ['Students with failed courses', Number(dash.students_with_failures)],
  ]
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(summary), [48, 18]), 'Summary')
  const missing: (string | number)[][] = [['Matric Number', 'Student Name', 'Course Code', 'Registration Type', 'Scores Missing', 'Components', 'Status'], ...(dash.missing ?? []).map((m: any) => [m.matric, m.name, m.course, m.type, Number(m.missing), Number(m.of), label.split(':')[0]])]
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(missing), [18, 30, 14, 18, 14, 12, 14]), 'Missing Results')
  const out: (string | number)[][] = [['Matric Number', 'Student Name', 'Course Code', 'Registration Type', 'Reason', 'Status'], ...(dash.outstanding ?? []).map((m: any) => [m.matric, m.name, m.course, m.type, m.reason, label.split(':')[0]])]
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(out), [18, 30, 14, 18, 30, 14]), 'Outstanding Courses')
  const stats: (string | number)[][] = [['Course Code', 'Course Title', 'Status', 'Registered', 'Results', 'Passed', 'Failed', 'Pass Rate %', 'Average Total'], ...(dash.course_stats ?? []).map((c: any) => [c.code, c.title, c.status, Number(c.registered), Number(c.results), Number(c.passed), Number(c.failed), Number(c.results) > 0 ? Math.round((100 * Number(c.passed)) / Number(c.results)) : '', c.average ?? ''])]
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(stats), [14, 36, 12, 12, 10, 10, 10, 12, 14]), 'Course Statistics')
  const dist: (string | number)[][] = [['GPA Range', 'Students'], ...(dash.gpa_dist ?? []).map((d: any) => [d.label, Number(d.students)])]
  XLSX.utils.book_append_sheet(wb, sized(XLSX.utils.aoa_to_sheet(dist), [30, 12]), 'GPA Distribution')
  XLSX.writeFile(wb, 'Level_Reports.xlsx')
}
