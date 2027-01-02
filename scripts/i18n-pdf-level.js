const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')
const rep = (s, a, b, f) => { if (!s.includes(a)) { console.log('  NOT FOUND in', f, ':', a.slice(0, 80)); return s } return s.split(a).join(b) }

const NEW = {
  completionApproved: "Programme completion approved on", finalCgpa: "Final CGPA", classificationAwarded: "classification as awarded",
  completionRecorded: "Programme completion approval recorded by the institution on", classificationRecorded: "classification as recorded",
  lvPending: "Pending", lvLevel: "Level", lvNoteComplete: "All results in this sheet are approved and published.",
  lvNoteIncomplete: "Some results are not yet approved and published. Values marked provisional are not final.",
  lvNoteCompletePdf: "All results shown are approved and published.",
  lvNoteIncompletePdf: "Some results are not yet approved and published. Values marked * are provisional and not final.",
  lvNo: "No.", lvMatricNumber: "Matric number", lvOverallCgpa: "Overall CGPA", lvOutstandingCourses: "Outstanding courses", lvStatus: "Status",
  lvProvisional: "Provisional", lvFinal: "Final", lvProv: "Prov.", lvSheetName: "Level result sheet", lvNotOfficial: "Not an official transcript",
  lvSummariesTitle: "Student academic summaries", lvSemGpa: "Sem GPA", lvCrAtt: "Cr. att.", lvCrEarn: "Cr. earn.", lvCgpaTd: "CGPA td", lvCgpa: "CGPA",
  lvCoursesPart: "Courses part", lvOf: "of", lvGenerated: "generated", lvPage: "page", lvNoCourses: "No courses registered", lvTitle: "Title",
  lvCreditUnits: "Credit units", lvIssue: "Issue", lvGradePoint: "Grade point", lvNote: "Note", lvRepeat: "Repeat",
  lvReportMissing: "Missing-result report", lvReportOutstanding: "Outstanding-course report", lvReportSummaries: "Student-by-student summaries",
  lvReportSheet: "Report", lvNothing: "Nothing to report.", lvSummaryTitle: "Student academic summary", lvProvisionalLower: "provisional",
  lvStage_not_submitted: "Not submitted", lvStage_lecturer_submitted: "With department", lvStage_pending_faculty: "With faculty",
  lvStage_pending_registry: "With registry", lvStage_pending_senate: "With senate", lvStage_senate_approved: "Approved, not published",
  lvStage_returned: "Returned to lecturer", lvStage_open: "Not finalised", lvStage_missing_scores: "Scores missing",
  xlPersonalCopy: "A personal copy generated from published results. It is not an official transcript.", xlGenerated: "Generated",
  xlInstitution: "Institution", xlCumulativeGpa: "Cumulative GPA", xlScaleMax: "Grading scale maximum", xlCreditsRequired: "Credits required",
  xlCreditsRemaining: "Credits remaining", xlSemestersPublished: "Semesters with published results", xlSemestersCompleted: "Semesters completed",
  xlSemester: "Semester", xlQualityPoints: "Quality points", xlAttempt: "Attempt", xlComponentBreakdown: "Component breakdown",
  xlNotConfigured: "not configured", xlSummary: "Summary", xlSemesters: "Semesters", xlCourses: "Courses"
}
const jp = 'src/lib/pdf/pdfLabels.en.json'
wr(jp, JSON.stringify({ ...JSON.parse(rd(jp)), ...NEW }, null, 2) + '\n')
const mp = 'messages/en.json'
const m = JSON.parse(rd(mp).replace(/^\uFEFF/, ''))
m.auto = m.auto || {}
m.auto.pdf = { ...(m.auto.pdf || {}), ...NEW }
wr(mp, JSON.stringify(m, null, 2) + '\n')

const HOOK = "\n  const L = await loadPdfLabels()"
const apply = (f, pairs, importLine) => {
  let s = rd(f)
  if (s.includes(importLine.marker)) { console.log('SKIP (done):', f); return }
  for (const [a, b] of pairs) s = rep(s, a, b, f)
  if (importLine.add) s = importLine.add + s
  wr(f, s)
  console.log('edited', f)
}

apply('src/lib/results/officialTranscriptPdf.tsx', [
  ["Programme completion approved on {new Date(", "{PL.completionApproved} {new Date("],
  ["Final CGPA {fmt(b.graduation.final_cgpa)}", "{PL.finalCgpa} {fmt(b.graduation.final_cgpa)}"],
  ["; classification as awarded: ${", "; ${PL.classificationAwarded}: ${"],
], { marker: 'PL.completionApproved' })

apply('src/lib/results/statementPdf.tsx', [
  ["Programme completion approval recorded by the institution on {new Date(", "{PL.completionRecorded} {new Date("],
  ["Final CGPA {fmt(bundle.graduation.final_cgpa)}", "{PL.finalCgpa} {fmt(bundle.graduation.final_cgpa)}"],
  ["; classification as recorded: ${", "; ${PL.classificationRecorded}: ${"],
], { marker: 'PL.completionRecorded' })

apply('src/lib/level/levelSheetFiles.tsx', [
  ["export function courseColumns(sheet: LevelSheet): LevelCol[] {", "const stageText = (stage: any, L: PdfLabels): string => (stage ? ((L as Record<string, string>)['lvStage_' + stage] ?? STAGE_LABEL[stage] ?? String(stage)) : '')\n\nexport function courseColumns(sheet: LevelSheet): LevelCol[] {"],
  ["export function cellText(student: any, col: LevelCol): string {", "export function cellText(student: any, col: LevelCol, L: PdfLabels = PDF_EN): string {"],
  ["if (u) return 'Pending'", "if (u) return L.lvPending"],
  ["cellText(s, c)", "cellText(s, c, L)"],
  ["export function sheetRows(sheet: LevelSheet): (string | number | null)[][] {", "export function sheetRows(sheet: LevelSheet, L: PdfLabels = PDF_EN): (string | number | null)[][] {"],
  ["| Level ${m.level} |", "| ${L.lvLevel} ${m.level} |"],
  ["'All results in this sheet are approved and published.'", "L.lvNoteComplete"],
  ["'Some results are not yet approved and published. Values marked provisional are not final.'", "L.lvNoteIncomplete"],
  ["'All results shown are approved and published.'", "L.lvNoteCompletePdf"],
  ["'Some results are not yet approved and published. Values marked * are provisional and not final.'", "L.lvNoteIncompletePdf"],
  ["['No.', 'Student', 'Matric number', 'Programme', ...cols.map(c => c.code || c.name), 'Semester GPA', 'Credits attempted', 'Credits earned', 'CGPA to date', 'Overall CGPA', 'Outstanding courses', 'Status']", "[L.lvNo, L.student, L.lvMatricNumber, L.programme, ...cols.map(c => c.code || c.name), L.semesterGpa, L.creditsAttempted, L.creditsEarned, L.cgpaToDate, L.lvOverallCgpa, L.lvOutstandingCourses, L.lvStatus]"],
  ["(s.provisional ? 'Provisional' : 'Final')", "(s.provisional ? L.lvProvisional : L.lvFinal)"],
  ["(s.provisional ? 'Prov.' : 'Final')", "(s.provisional ? L.lvProv : L.lvFinal)"],
  ["export async function downloadLevelXlsx(sheet: LevelSheet): Promise<void> {", "export async function downloadLevelXlsx(sheet: LevelSheet): Promise<void> {" + HOOK],
  ["makeXlsx(sheetRows(sheet), 'Level result sheet')", "makeXlsx(sheetRows(sheet, L), L.lvSheetName)"],
  ["export async function downloadLevelPdf(sheet: LevelSheet): Promise<void> {", "export async function downloadLevelPdf(sheet: LevelSheet): Promise<void> {" + HOOK],
  ["subject=\"Not an official transcript\"", "subject={L.lvNotOfficial}"],
  ["title=\"Student academic summaries\"", "title={L.lvSummariesTitle}"],
  ["}}>Student</Text>", "}}>{L.student}</Text>"],
  ["['Sem GPA', 'Cr. att.', 'Cr. earn.', 'CGPA td', 'CGPA', 'Status']", "[L.lvSemGpa, L.lvCrAtt, L.lvCrEarn, L.lvCgpaTd, L.lvCgpa, L.lvStatus]"],
  [" | Courses part ${ci + 1} of ${chunks.length}", " | ${L.lvCoursesPart} ${ci + 1} ${L.lvOf} ${chunks.length}"],
  [" - generated ${new Date(String(m.generated_at)).toLocaleDateString('en-GB')} - page ${pageNumber} of ${totalPages}", " - ${L.lvGenerated} ${new Date(String(m.generated_at)).toLocaleDateString(L.dateLocale || 'en-GB')} - ${L.lvPage} ${pageNumber} ${L.lvOf} ${totalPages}"],
  ["export function buildReport(sheet: LevelSheet, kind: ReportKind): TableReport {", "export function buildReport(sheet: LevelSheet, kind: ReportKind, L: PdfLabels = PDF_EN): TableReport {"],
  ["'No courses registered'", "L.lvNoCourses"],
  ["['Student', 'Matric number', 'Programme', 'Course', 'Title', 'Credit units', 'Issue']", "[L.student, L.lvMatricNumber, L.programme, L.course, L.lvTitle, L.lvCreditUnits, L.lvIssue]"],
  ["['Student', 'Matric number', 'Programme', 'Course', 'Title', 'Credit units']", "[L.student, L.lvMatricNumber, L.programme, L.course, L.lvTitle, L.lvCreditUnits]"],
  ["['Student', 'Matric number', 'Programme', 'Course', 'Title', 'Units', 'Score', 'Grade', 'Grade point', 'Note', 'Semester GPA', 'CGPA', 'Status']", "[L.student, L.lvMatricNumber, L.programme, L.course, L.lvTitle, L.units, L.score, L.grade, L.lvGradePoint, L.lvNote, L.semesterGpa, L.lvCgpa, L.lvStatus]"],
  ["? 'Repeat' :", "? L.lvRepeat :"],
  ["title: REPORT_LABEL.missing", "title: L.lvReportMissing"],
  ["title: REPORT_LABEL.outstanding", "title: L.lvReportOutstanding"],
  ["title: REPORT_LABEL.summaries", "title: L.lvReportSummaries"],
  ["STAGE_LABEL[u.stage] ?? u.stage ?? 'Pending'", "(stageText(u.stage, L) || L.lvPending)"],
  ["STAGE_LABEL[u.stage] ?? u.stage ?? ''", "stageText(u.stage, L)"],
  ["export async function downloadReportXlsx(sheet: LevelSheet, kind: ReportKind): Promise<void> {", "export async function downloadReportXlsx(sheet: LevelSheet, kind: ReportKind): Promise<void> {" + HOOK],
  ["export async function downloadReportPdf(sheet: LevelSheet, kind: ReportKind): Promise<void> {", "export async function downloadReportPdf(sheet: LevelSheet, kind: ReportKind): Promise<void> {" + HOOK],
  ["buildReport(sheet, kind)", "buildReport(sheet, kind, L)"],
  ["XLSX.utils.book_append_sheet(wb, ws, 'Report')", "XLSX.utils.book_append_sheet(wb, ws, L.lvReportSheet)"],
  [">Nothing to report.</Text>", ">{L.lvNothing}</Text>"],
  [">Student academic summary</Text>", ">{L.lvSummaryTitle}</Text>"],
  [">Name: {s.name}</Text>", ">{L.name}: {s.name}</Text>"],
  [">Matric number: {s.matriculation_number", ">{L.lvMatricNumber}: {s.matriculation_number"],
  [">Programme: {s.programme ?? '-'} | Level {m.level} |", ">{L.programme}: {s.programme ?? '-'} | {L.lvLevel} {m.level} |"],
  [">Department: {m.department}</Text>", ">{L.department}: {m.department}</Text>"],
  ["tc('42%', true)}>Course</Text>", "tc('42%', true)}>{L.course}</Text>"],
  ["tc('10%', true)}>Units</Text>", "tc('10%', true)}>{L.units}</Text>"],
  ["tc('12%', true)}>Score</Text>", "tc('12%', true)}>{L.score}</Text>"],
  ["tc('12%', true)}>Grade</Text>", "tc('12%', true)}>{L.grade}</Text>"],
  ["tc('12%', true)}>Grade point</Text>", "tc('12%', true)}>{L.lvGradePoint}</Text>"],
  ["tc('12%', true)}>Note</Text>", "tc('12%', true)}>{L.lvNote}</Text>"],
  ["' (provisional)'", "` (${L.lvProvisionalLower})`"],
  [">Semester GPA: {", ">{L.semesterGpa}: {"],
  [">Credits attempted: {", ">{L.creditsAttempted}: {"],
  ["| Credits earned: {", "| {L.creditsEarned}: {"],
  [">CGPA to date: {", ">{L.cgpaToDate}: {"],
  ["| Overall CGPA: {", "| {L.lvOverallCgpa}: {"],
  [">Status: {s.status_label", ">{L.lvStatus}: {s.status_label"],
  [">Outstanding courses: {(s.outstanding", ">{L.lvOutstandingCourses}: {(s.outstanding"],
], { marker: 'lvPending', add: "import { PDF_EN, loadPdfLabels, type PdfLabels } from '@/lib/pdf/pdfLabels'\n" })

apply('src/lib/results/statementExports.tsx', [
  ["export async function downloadStatementXlsx(bundle: ResultsBundle, exportId: string): Promise<void> {", "export async function downloadStatementXlsx(bundle: ResultsBundle, exportId: string): Promise<void> {" + HOOK],
  ["['STATEMENT OF RESULTS - UNOFFICIAL']", "[L.statementTitle.toUpperCase()]"],
  ["['A personal copy generated from published results. It is not an official transcript.']", "[L.xlPersonalCopy]"],
  ["['Reference', ref]", "[L.reference, ref]"],
  ["['Generated', new Date().toISOString()]", "[L.xlGenerated, new Date().toISOString()]"],
  ["['Institution', bundle.institution.name]", "[L.xlInstitution, bundle.institution.name]"],
  ["['Student', `", "[L.student, `"],
  ["['Matriculation number', (p.", "[L.matricNumber, (p."],
  ["['Programme', p.programme_name]", "[L.programme, p.programme_name]"],
  ["['Department', p.department_name]", "[L.department, p.department_name]"],
  ["['Faculty', p.faculty_name]", "[L.faculty, p.faculty_name]"],
  ["['Cumulative GPA', t.cgpa]", "[L.xlCumulativeGpa, t.cgpa]"],
  ["['Grading scale maximum', ", "[L.xlScaleMax, "],
  ["['Credits earned', t.credits_earned]", "[L.creditsEarned, t.credits_earned]"],
  ["['Credits required', ", "[L.xlCreditsRequired, "],
  ["['Credits remaining', ", "[L.xlCreditsRemaining, "],
  ["['Semesters with published results', ", "[L.xlSemestersPublished, "],
  ["['Semesters completed', ", "[L.xlSemestersCompleted, "],
  ["['Session', 'Semester', 'Semester GPA', 'Cumulative GPA', 'Credits attempted', 'Credits earned', 'Quality points', 'Status']", "[L.session, L.xlSemester, L.semesterGpa, L.xlCumulativeGpa, L.creditsAttempted, L.creditsEarned, L.xlQualityPoints, L.lvStatus]"],
  ["['Session', 'Semester', 'Code', 'Course title', 'Credit units', 'Score', 'Grade', 'Grade point', 'Quality points', 'Outcome', 'Attempt', 'Credits earned', 'Component breakdown']", "[L.session, L.xlSemester, L.code, L.courseTitle, L.lvCreditUnits, L.score, L.grade, L.lvGradePoint, L.xlQualityPoints, L.outcome, L.xlAttempt, L.creditsEarned, L.xlComponentBreakdown]"],
  ["c.outcome ?? 'not configured'", "c.outcome ?? L.xlNotConfigured"],
  ["aoa_to_sheet(summary), 'Summary')", "aoa_to_sheet(summary), L.xlSummary)"],
  ["aoa_to_sheet(semesterRows), 'Semesters')", "aoa_to_sheet(semesterRows), L.xlSemesters)"],
  ["aoa_to_sheet(courseRows), 'Courses')", "aoa_to_sheet(courseRows), L.xlCourses)"],
], { marker: 'L.xlSummary' })