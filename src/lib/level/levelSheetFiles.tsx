import { PDF_EN, loadOrgPdfLabels, type PdfLabels } from '@/lib/pdf/pdfLabels'
export interface LevelSheet { meta: Record<string, any>; students: any[] }
export interface LevelCol { key: string; code: string; name: string; unit: number | null }

export const STAGE_LABEL: Record<string, string> = {
  not_submitted: 'Not submitted', lecturer_submitted: 'With department', pending_faculty: 'With faculty', pending_registry: 'With registry',
  pending_senate: 'With senate', senate_approved: 'Approved, not published', returned: 'Returned to lecturer', open: 'Not finalised', missing_scores: 'Scores missing',
}

const stageText = (stage: any, L: PdfLabels): string => (stage ? ((L as Record<string, string>)['lvStage_' + stage] ?? STAGE_LABEL[stage] ?? String(stage)) : '')

export function courseColumns(sheet: LevelSheet): LevelCol[] {
  const map = new Map<string, LevelCol>()
  for (const s of sheet.students) {
    for (const c of [...(s.courses ?? []), ...(s.unapproved ?? [])]) {
      const key = String(c.code ?? c.name)
      if (!map.has(key)) map.set(key, { key, code: String(c.code ?? ''), name: String(c.name ?? ''), unit: c.credit_unit ?? null })
    }
  }
  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key))
}

export function cellText(student: any, col: LevelCol, L: PdfLabels = PDF_EN): string {
  const c = (student.courses ?? []).find((x: any) => String(x.code ?? x.name) === col.key)
  if (c) return `${c.total_score ?? ''}${c.grade_letter ? ' ' + c.grade_letter : ''}${c.is_repeat ? ' (R)' : ''}`.trim() || '-'
  const u = (student.unapproved ?? []).find((x: any) => String(x.code ?? x.name) === col.key)
  if (u) return L.lvPending
  return '-'
}

const num = (v: any) => (v === null || v === undefined || v === '' ? '-' : String(v))

export function sheetRows(sheet: LevelSheet, L: PdfLabels = PDF_EN): (string | number | null)[][] {
  const m = sheet.meta
  const cols = courseColumns(sheet)
  const rows: (string | number | null)[][] = [
    [String(m.label)],
    [`${m.department} | ${m.programme} | ${L.lvLevel} ${m.level} | ${m.session} ${m.term}`],
    [m.complete ? (m.note_complete ?? L.lvNoteComplete) : (m.note_incomplete ?? L.lvNoteIncomplete)],
    [],
    [L.lvNo, L.student, L.lvMatricNumber, L.programme, ...cols.map(c => c.code || c.name), L.semesterGpa, L.creditsAttempted, L.creditsEarned, L.cgpaToDate, L.lvOverallCgpa, L.lvOutstandingCourses, L.lvStatus],
  ]
  sheet.students.forEach((s, i) => {
    rows.push([i + 1, s.name, s.matriculation_number ?? s.admission_number ?? '', s.programme, ...cols.map(c => cellText(s, c, L)),
      num(s.semester?.gpa), num(s.semester?.credits_attempted), num(s.semester?.credits_earned), num(s.semester?.cgpa_to_date), num(s.cumulative?.cgpa),
      (s.outstanding ?? []).map((o: any) => o.code ?? o.name).join(', '), s.status_label ?? (s.provisional ? L.lvProvisional : L.lvFinal)])
  })
  return rows
}

const colName = (i: number): string => { let s = ''; let n = i + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26) } return s }
const esc = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export async function makeXlsx(rows: (string | number | null)[][], sheetName: string): Promise<Blob> {
  const JSZip = (await import('jszip')).default
  const zip = new JSZip()
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  zip.file('[Content_Types].xml', head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
  zip.file('_rels/.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
  zip.file('xl/workbook.xml', head + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheetName.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`)
  zip.file('xl/_rels/workbook.xml.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
  const body = rows.map((row, r) => `<row r="${r + 1}">` + row.map((v, c) => {
    if (v === null || v === undefined || v === '') return ''
    const ref = colName(c) + (r + 1)
    return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(String(v))}</t></is></c>`
  }).join('') + '</row>').join('')
  zip.file('xl/worksheets/sheet1.xml', head + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`)
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

const fname = (sheet: LevelSheet, ext: string) =>
  `Level_Result_Sheet_${String(sheet.meta.department).replace(/\W+/g, '_')}_${String(sheet.meta.level).replace(/\W+/g, '_')}_${String(sheet.meta.term).replace(/\W+/g, '_')}.${ext}`

export async function downloadLevelXlsx(sheet: LevelSheet): Promise<void> {
  const L = await loadOrgPdfLabels()
  const { saveAs } = await import('file-saver')
  saveAs(await makeXlsx(sheetRows(sheet, L), L.lvSheetName), fname(sheet, 'xlsx'))
}

export async function downloadLevelPdf(sheet: LevelSheet): Promise<void> {
  const L = await loadOrgPdfLabels()
  const [{ pdf, Document, Page, Text, View }, { saveAs }] = await Promise.all([import('@react-pdf/renderer'), import('file-saver')])
  const m = sheet.meta
  const cols = courseColumns(sheet)
  const chunks: LevelCol[][] = []
  for (let i = 0; i < Math.max(cols.length, 1); i += 10) chunks.push(cols.slice(i, i + 10))
  const W = 842 - 48
  const cell = { fontSize: 7, padding: 2, borderBottomWidth: 0.5, borderBottomColor: '#cccccc' } as const
  const doc = (
    <Document title={String(m.label)} subject={L.lvNotOfficial}>
      {chunks.map((chunk, ci) => {
        const last = ci === chunks.length - 1
        const fixed = 120 + (last ? 6 * 40 : 0)
        const cw = Math.min(64, Math.floor((W - fixed) / Math.max(chunk.length, 1)))
        return (
          <Page key={ci} size="A4" orientation="landscape" style={{ padding: 24, fontFamily: 'Helvetica' }}>
            <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold' }}>{String(m.label)}</Text>
            <Text style={{ fontSize: 8, marginTop: 2 }}>{`${m.department} | ${m.programme} | ${L.lvLevel} ${m.level} | ${m.session} ${m.term}`}{chunks.length > 1 ? ` | ${L.lvCoursesPart} ${ci + 1} ${L.lvOf} ${chunks.length}` : ''}</Text>
            <Text style={{ fontSize: 7, color: '#8a4b00', marginBottom: 6 }}>{m.complete ? (m.note_complete ?? L.lvNoteCompletePdf) : (m.note_incomplete ?? L.lvNoteIncompletePdf)}</Text>
            <View style={{ flexDirection: 'row', backgroundColor: '#eef1f7' }}>
              <Text style={{ ...cell, width: 120, fontFamily: 'Helvetica-Bold' }}>{L.student}</Text>
              {chunk.map(c => <Text key={c.key} style={{ ...cell, width: cw, fontFamily: 'Helvetica-Bold' }}>{c.code || c.name}{c.unit ? ` (${c.unit})` : ''}</Text>)}
              {last ? [L.lvSemGpa, L.lvCrAtt, L.lvCrEarn, L.lvCgpaTd, L.lvCgpa, L.lvStatus].map(h => <Text key={h} style={{ ...cell, width: 40, fontFamily: 'Helvetica-Bold' }}>{h}</Text>) : null}
            </View>
            {sheet.students.map((s, si) => (
              <View key={si} wrap={false} style={{ flexDirection: 'row' }}>
                <Text style={{ ...cell, width: 120 }}>{`${si + 1}. ${s.name}${s.matriculation_number ? ' (' + s.matriculation_number + ')' : ''}`}</Text>
                {chunk.map(c => <Text key={c.key} style={{ ...cell, width: cw }}>{cellText(s, c, L)}</Text>)}
                {last ? [num(s.semester?.gpa) + (s.provisional ? '*' : ''), num(s.semester?.credits_attempted), num(s.semester?.credits_earned), num(s.semester?.cgpa_to_date), num(s.cumulative?.cgpa), (s.status_label ?? (s.provisional ? L.lvProv : L.lvFinal))]
                  .map((v, vi) => <Text key={vi} style={{ ...cell, width: 40 }}>{v}</Text>) : null}
              </View>
            ))}
            <Text fixed style={{ position: 'absolute', bottom: 12, left: 24, right: 24, fontSize: 7, color: '#666666', textAlign: 'center' }}
              render={({ pageNumber, totalPages }) => `${m.label} - ${L.lvGenerated} ${new Date(String(m.generated_at)).toLocaleDateString(L.dateLocale || 'en-GB')} - ${L.lvPage} ${pageNumber} ${L.lvOf} ${totalPages}`} />
          </Page>
        )
      })}
    </Document>
  )
  saveAs(await pdf(doc).toBlob(), fname(sheet, 'pdf'))
}


export type ReportKind = 'missing' | 'outstanding' | 'summaries'
export const REPORT_LABEL: Record<ReportKind, string> = { missing: 'Missing-result report', outstanding: 'Outstanding-course report', summaries: 'Student-by-student summaries' }

export interface TableReport { title: string; subtitle: string; headers: string[]; rows: (string | number)[][]; widths: number[] }

export function buildReport(sheet: LevelSheet, kind: ReportKind, L: PdfLabels = PDF_EN): TableReport {
  const m = sheet.meta
  const subtitle = `${m.department} | ${m.programme} | ${L.lvLevel} ${m.level} | ${m.session} ${m.term}`
  const who = (s: any) => [s.name, s.matriculation_number ?? s.admission_number ?? '', s.programme ?? '']
  if (kind === 'missing') {
    const rows: (string | number)[][] = []
    for (const s of sheet.students) {
      if ((s.courses ?? []).length === 0 && (s.unapproved ?? []).length === 0) rows.push([...who(s), '-', '-', '', L.lvNoCourses])
      for (const u of s.unapproved ?? []) rows.push([...who(s), u.code ?? '', u.name ?? '', u.credit_unit ?? '', stageText(u.stage, L)])
    }
    return { title: L.lvReportMissing, subtitle, headers: [L.student, L.lvMatricNumber, L.programme, L.course, L.lvTitle, L.lvCreditUnits, L.lvIssue], rows, widths: [3, 2, 2, 1.5, 3, 1, 2.5] }
  }
  if (kind === 'outstanding') {
    const rows: (string | number)[][] = []
    for (const s of sheet.students) for (const o of s.outstanding ?? []) rows.push([...who(s), o.code ?? '', o.name ?? '', o.credit_unit ?? ''])
    return { title: L.lvReportOutstanding, subtitle, headers: [L.student, L.lvMatricNumber, L.programme, L.course, L.lvTitle, L.lvCreditUnits], rows, widths: [3, 2, 2, 1.5, 3, 1] }
  }
  const rows: (string | number)[][] = []
  const tail = (s: any) => [num(s.semester?.gpa), num(s.cumulative?.cgpa), s.status_label ?? (s.provisional ? L.lvProvisional : L.lvFinal)]
  for (const s of sheet.students) {
    for (const c of s.courses ?? []) rows.push([...who(s), c.code ?? '', c.name ?? '', c.credit_unit ?? '', num(c.total_score), c.grade_letter ?? '', num(c.grade_points), c.is_repeat ? L.lvRepeat : '', ...tail(s)])
    for (const u of s.unapproved ?? []) rows.push([...who(s), u.code ?? '', u.name ?? '', u.credit_unit ?? '', '-', '-', '-', stageText(u.stage, L), ...tail(s)])
    if ((s.courses ?? []).length === 0 && (s.unapproved ?? []).length === 0) rows.push([...who(s), '-', '-', '', '-', '-', '-', L.lvNoCourses, ...tail(s)])
  }
  return { title: L.lvReportSummaries, subtitle, headers: [L.student, L.lvMatricNumber, L.programme, L.course, L.lvTitle, L.units, L.score, L.grade, L.lvGradePoint, L.lvNote, L.semesterGpa, L.lvCgpa, L.lvStatus], rows, widths: [3, 2, 2, 1.5, 3, 1, 1, 1, 1, 1.5, 1.2, 1.2, 1.8] }
}

const rname = (sheet: LevelSheet, kind: ReportKind, ext: string) =>
  `${kind === 'missing' ? 'Missing_results' : kind === 'outstanding' ? 'Outstanding_courses' : 'Student_summaries'}_${String(sheet.meta.department).replace(/\W+/g, '_')}_${String(sheet.meta.level).replace(/\W+/g, '_')}_${String(sheet.meta.term).replace(/\W+/g, '_')}.${ext}`

export async function downloadReportXlsx(sheet: LevelSheet, kind: ReportKind): Promise<void> {
  const L = await loadOrgPdfLabels()
  const XLSX = await import('xlsx')
  const r = buildReport(sheet, kind, L)
  const aoa: any[][] = [[String(sheet.meta.label)], [`${r.title} | ${r.subtitle}`], [], r.headers, ...r.rows]
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws['!cols'] = r.headers.map((h, i) => ({ wch: Math.min(40, Math.max(h.length + 2, ...r.rows.slice(0, 200).map(row => String(row[i] ?? '').length + 2))) }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, L.lvReportSheet)
  XLSX.writeFile(wb, rname(sheet, kind, 'xlsx'))
}

export async function downloadReportPdf(sheet: LevelSheet, kind: ReportKind): Promise<void> {
  const L = await loadOrgPdfLabels()
  const [{ pdf, Document, Page, Text, View }, { saveAs }] = await Promise.all([import('@react-pdf/renderer'), import('file-saver')])
  const m = sheet.meta
  const foot = (
    <Text fixed style={{ position: 'absolute', bottom: 12, left: 24, right: 24, fontSize: 7, color: '#666666', textAlign: 'center' }}
      render={({ pageNumber, totalPages }) => `${m.label} - ${L.lvGenerated} ${new Date(String(m.generated_at)).toLocaleDateString(L.dateLocale || 'en-GB')} - ${L.lvPage} ${pageNumber} ${L.lvOf} ${totalPages}`} />
  )
  if (kind !== 'summaries') {
    const r = buildReport(sheet, kind, L)
    const total = r.widths.reduce((a, b) => a + b, 0)
    const cell = (i: number) => ({ width: `${(r.widths[i] / total) * 100}%`, fontSize: 7, padding: 2, borderBottomWidth: 0.5, borderBottomColor: '#cccccc' } as const)
    const doc = (
      <Document title={r.title} subject={L.lvNotOfficial}>
        <Page size="A4" orientation="landscape" style={{ padding: 24, paddingBottom: 36, fontFamily: 'Helvetica' }}>
          <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold' }}>{r.title}</Text>
          <Text style={{ fontSize: 8, marginBottom: 6 }}>{r.subtitle}</Text>
          <View fixed style={{ flexDirection: 'row', backgroundColor: '#eef1f7' }}>{r.headers.map((h, i) => <Text key={i} style={{ ...cell(i), fontFamily: 'Helvetica-Bold' }}>{h}</Text>)}</View>
          {r.rows.length === 0 ? <Text style={{ fontSize: 9, marginTop: 8 }}>{L.lvNothing}</Text> : r.rows.map((row, ri) => (
            <View key={ri} wrap={false} style={{ flexDirection: 'row' }}>{row.map((v, i) => <Text key={i} style={cell(i)}>{String(v ?? '')}</Text>)}</View>))}
          {foot}
        </Page>
      </Document>
    )
    saveAs(await pdf(doc).toBlob(), rname(sheet, kind, 'pdf'))
    return
  }
  const line = { fontSize: 8, marginBottom: 2 } as const
  const tc = (w: string, bold = false) => ({ width: w, fontSize: 8, padding: 2, borderBottomWidth: 0.5, borderBottomColor: '#cccccc', fontFamily: bold ? 'Helvetica-Bold' : 'Helvetica' } as const)
  const doc = (
    <Document title={L.lvSummariesTitle} subject={L.lvNotOfficial}>
      {sheet.students.map((s, si) => (
        <Page key={si} size="A4" style={{ padding: 32, paddingBottom: 40, fontFamily: 'Helvetica' }}>
          <Text style={{ fontSize: 13, fontFamily: 'Helvetica-Bold' }}>{L.lvSummaryTitle}</Text>
          <Text style={{ fontSize: 8, color: '#8a4b00', marginBottom: 8 }}>{String(m.label)}</Text>
          <Text style={line}>{L.name}: {s.name}</Text>
          <Text style={line}>{L.lvMatricNumber}: {s.matriculation_number ?? s.admission_number ?? '-'}</Text>
          <Text style={line}>{L.programme}: {s.programme ?? '-'} | {L.lvLevel} {m.level} | {m.session} {m.term}</Text>
          <Text style={{ ...line, marginBottom: 8 }}>{L.department}: {m.department}</Text>
          <View style={{ flexDirection: 'row', backgroundColor: '#eef1f7' }}>
            <Text style={tc('42%', true)}>{L.course}</Text><Text style={tc('10%', true)}>{L.units}</Text><Text style={tc('12%', true)}>{L.score}</Text><Text style={tc('12%', true)}>{L.grade}</Text><Text style={tc('12%', true)}>{L.lvGradePoint}</Text><Text style={tc('12%', true)}>{L.lvNote}</Text>
          </View>
          {(s.courses ?? []).map((c: any, i: number) => (
            <View key={i} wrap={false} style={{ flexDirection: 'row' }}>
              <Text style={tc('42%')}>{`${c.code ?? ''} ${c.name ?? ''}`}</Text><Text style={tc('10%')}>{num(c.credit_unit)}</Text><Text style={tc('12%')}>{num(c.total_score)}</Text>
              <Text style={tc('12%')}>{c.grade_letter ?? '-'}</Text><Text style={tc('12%')}>{num(c.grade_points)}</Text><Text style={tc('12%')}>{c.is_repeat ? L.lvRepeat : ''}</Text>
            </View>))}
          {(s.unapproved ?? []).map((u: any, i: number) => (
            <View key={'u' + i} wrap={false} style={{ flexDirection: 'row' }}>
              <Text style={tc('42%')}>{`${u.code ?? ''} ${u.name ?? ''}`}</Text><Text style={tc('10%')}>{num(u.credit_unit)}</Text>
              <Text style={{ ...tc('48%'), color: '#8a4b00' }}>{(stageText(u.stage, L) || L.lvPending)}</Text>
            </View>))}
          <View style={{ marginTop: 10 }}>
            <Text style={line}>{L.semesterGpa}: {num(s.semester?.gpa)}{s.provisional && s.semester?.gpa != null ? ` (${L.lvProvisionalLower})` : ''}</Text>
            <Text style={line}>{L.creditsAttempted}: {num(s.semester?.credits_attempted)} | {L.creditsEarned}: {num(s.semester?.credits_earned)}</Text>
            <Text style={line}>{L.cgpaToDate}: {num(s.semester?.cgpa_to_date)} | {L.lvOverallCgpa}: {num(s.cumulative?.cgpa)}</Text>
            <Text style={line}>{L.lvStatus}: {s.status_label ?? (s.provisional ? L.lvProvisional : L.lvFinal)}</Text>
            {(s.outstanding ?? []).length > 0 && <Text style={{ ...line, color: '#b00020' }}>{L.lvOutstandingCourses}: {(s.outstanding as any[]).map(o => o.code ?? o.name).join(', ')}</Text>}
          </View>
          {foot}
        </Page>))}
    </Document>
  )
  saveAs(await pdf(doc).toBlob(), rname(sheet, kind, 'pdf'))
}
