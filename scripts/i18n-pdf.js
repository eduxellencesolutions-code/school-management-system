const fs = require('fs'), path = require('path')
const root = process.cwd()
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const wr = (p, s) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), s, 'utf8') }

const DICT = {
  withdrawn: "Withdrawn", officialTitle: "Official academic transcript", student: "Student",
  matricNumber: "Matriculation number", programme: "Programme", department: "Department", faculty: "Faculty",
  refDate: "Reference / date of issue", levelStatus: "Level / status",
  creditsAttempted: "Credits attempted", creditsEarned: "Credits earned",
  code: "Code", courseTitle: "Course title", units: "Units", score: "Score", grade: "Grade", gp: "GP", outcome: "Outcome",
  transcriptNote: "This transcript reflects the published results held by the institution on the date of issue.",
  authenticity: "Authenticity", fingerprint: "Document fingerprint (SHA-256):",
  unofficial: "Unofficial", statementTitle: "Statement of results - unofficial",
  classHistory: "Class and promotion history", session: "Session", term: "Term", classLabel: "Class",
  average: "Average", position: "Position", subject: "Subject", total: "Total", outOf: "Out of", remark: "Remark",
  course: "Course", studentsCol: "Students", mean: "Mean", median: "Median", highest: "Highest", lowest: "Lowest",
  passRate: "Pass rate", sn: "S/N", matric: "Matric", name: "Name", points: "Points",
  courses: "Courses", gradedResults: "Graded results", graded: "Graded", incomplete: "Incomplete",
  semesterGpa: "Semester GPA", creditsThisSemester: "Credits this semester", cgpaToDate: "CGPA to date", creditsEarnedToDate: "Credits earned to date",
  lecturerDisclaimer: "Prepared by the lecturer using Eduxellence Results. This is an independent lecturer workspace and not an officially authorised institutional result-processing account. Results are not official until approved through the institution.",
  studentDisclaimer: "This is a personal academic summary prepared by the student using Eduxellence Results. It is not an official transcript, carries no signature or seal, and must not be treated as proof of results for admission, employment or verification.",
  mixedScales: "The student's semesters use grading scales with different maximum points, so the CGPA combines figures from different scales.",
  personalSummaryTitle: "Semester academic summary - personal record, not an official transcript",
  termSummaryTitle: "Term result summary", termSummarySubject: "Lecturer-prepared term summary"
}

wr('src/lib/pdf/pdfLabels.en.json', JSON.stringify(DICT, null, 2) + '\n')
wr('src/lib/pdf/pdfLabels.ts', [
  "import EN from './pdfLabels.en.json'",
  "",
  "export type PdfLabels = typeof EN",
  "export const PDF_EN: PdfLabels = EN",
  "",
  "export function pdfLabelsFrom(t: any): PdfLabels {",
  "  const base = PDF_EN as Record<string, string>",
  "  const out: Record<string, string> = {}",
  "  for (const k of Object.keys(base)) {",
  "    try { out[k] = typeof t.has === 'function' && !t.has(k) ? base[k] : t(k) } catch { out[k] = base[k] }",
  "  }",
  "  return out as PdfLabels",
  "}",
  ""
].join('\n'))

const chk = (k) => { if (!(k in DICT)) throw new Error('missing dict key ' + k); return k }
const plain = (en, k) => [`>${en}</Text>`, `>{PL.${chk(k)}}</Text>`]
const upper = (en, k) => [`>${en}</Text>`, `>{PL.${chk(k)}.toUpperCase()}</Text>`]
const stat = (en, k) => [`label="${en}"`, `label={PL.${chk(k)}.toUpperCase()}`]
const head = [['Student','student'],['Matriculation number','matricNumber'],['Programme','programme'],['Department','department'],['Faculty','faculty'],['Reference / date of issue','refDate'],['Level / status','levelStatus'],['Code','code'],['Course title','courseTitle'],['Units','units'],['Score','score'],['Grade','grade'],['GP','gp'],['Outcome','outcome']].map(([a,b]) => plain(a,b))
const credits = [upper('CREDITS ATTEMPTED','creditsAttempted'), upper('CREDITS EARNED','creditsEarned')]
const hist = [['Class and promotion history','classHistory'],['Session','session'],['Term','term'],['Class','classLabel'],['Average','average'],['Position','position'],['Subject','subject'],['Total','total'],['Out of','outOf'],['Remark','remark'],['Grade','grade']].map(([a,b]) => plain(a,b))
const SIG = (name, args, type) => [`export function ${name}(${args}: ${type}) {`]

const FILES = [
  { f: 'src/lib/results/officialTranscriptPdf.tsx',
    sig: ['export function OfficialTranscriptDocument({ issue, verifyPage, qr, codeIncluded }: Props) {', 'export function OfficialTranscriptDocument({ issue, verifyPage, qr, codeIncluded, labels }: Props & { labels?: Partial<PdfLabels> }) {'],
    reps: [...head, ...credits, upper('WITHDRAWN','withdrawn'), upper('OFFICIAL ACADEMIC TRANSCRIPT','officialTitle'), plain('This transcript reflects the published results held by the institution on the date of issue.','transcriptNote'), plain('Authenticity','authenticity'), plain('Document fingerprint (SHA-256):','fingerprint')] },
  { f: 'src/lib/results/statementPdf.tsx',
    sig: ['export function StatementDocument({ bundle, reference, generatedAt }: Props) {', 'export function StatementDocument({ bundle, reference, generatedAt, labels }: Props & { labels?: Partial<PdfLabels> }) {'],
    reps: [...head, ...credits, upper('UNOFFICIAL','unofficial'), upper('STATEMENT OF RESULTS - UNOFFICIAL','statementTitle')] },
  { f: 'src/lib/documents/TranscriptPdf.tsx',
    sig: ['export function TranscriptPdf({ doc, qr, logo, sigs, seal, preview, verifyHost }: Props) {', 'export function TranscriptPdf({ doc, qr, logo, sigs, seal, preview, verifyHost, labels }: Props & { labels?: Partial<PdfLabels> }) {'],
    reps: hist },
  { f: 'src/lib/documents/TemplatePdfTranscript.tsx',
    sig: ['assets: TTAssets; preview: boolean; verifyHost: string }) {', 'assets: TTAssets; preview: boolean; verifyHost: string; labels?: Partial<PdfLabels> }) {'],
    sig2: ['export function TemplatedTranscript({ doc, layout, bg, assets, preview, verifyHost }:', 'export function TemplatedTranscript({ doc, layout, bg, assets, preview, verifyHost, labels }:'],
    reps: hist },
  { f: 'src/lib/personal/reportPdf.tsx',
    sigs: [
      ['export function LecturerReportDocument({ report }: { report: any }) {', 'export function LecturerReportDocument({ report, labels }: { report: any; labels?: Partial<PdfLabels> }) {'],
      ['export function StudentReportDocument({ report }: { report: any }) {', 'export function StudentReportDocument({ report, labels }: { report: any; labels?: Partial<PdfLabels> }) {']
    ],
    reps: [['Course','course'],['Units','units'],['Students','studentsCol'],['Mean','mean'],['Highest','highest'],['Lowest','lowest'],['Pass rate','passRate'],['S/N','sn'],['Matric','matric'],['Name','name'],['Total','total'],['Grade','grade'],['Points','points'],['Outcome','outcome'],['Code','code'],['Course title','courseTitle'],['Score','score']].map(([a,b]) => plain(a,b)).concat([
      plain(DICT.lecturerDisclaimer, 'lecturerDisclaimer'), plain(DICT.studentDisclaimer, 'studentDisclaimer'), plain(DICT.mixedScales, 'mixedScales'),
      upper('SEMESTER ACADEMIC SUMMARY - PERSONAL RECORD, NOT AN OFFICIAL TRANSCRIPT', 'personalSummaryTitle'),
      ['title="Term result summary"', 'title={PL.termSummaryTitle}'], ['subject="Lecturer-prepared term summary"', 'subject={PL.termSummarySubject}'],
      stat('COURSES','courses'), stat('STUDENTS','studentsCol'), stat('GRADED RESULTS','gradedResults'), stat('PASS RATE','passRate'), stat('INCOMPLETE','incomplete'), stat('GRADED','graded'),
      stat('MEAN','mean'), stat('MEDIAN','median'), stat('HIGHEST','highest'), stat('LOWEST','lowest'), stat('SEMESTER GPA','semesterGpa'),
      stat('CREDITS THIS SEMESTER','creditsThisSemester'), stat('CGPA TO DATE','cgpaToDate'), stat('CREDITS EARNED TO DATE','creditsEarnedToDate')
    ]) }
]

const HOOK = '\n  const PL = { ...PDF_EN, ...(labels ?? {}) }'
for (const spec of FILES) {
  let s = rd(spec.f)
  if (s.includes("@/lib/pdf/pdfLabels")) { console.log('SKIP (already done):', spec.f); continue }
  s = s.replace(/^import /m, "import { PDF_EN, type PdfLabels } from '@/lib/pdf/pdfLabels'\nimport ")
  const sigs = spec.sigs ? spec.sigs : [spec.sig]
  for (const [a, b] of sigs) { if (!s.includes(a)) console.log('  SIGNATURE NOT FOUND:', a.slice(0, 70)); else s = s.replace(a, b + HOOK) }
  if (spec.sig2) { if (!s.includes(spec.sig2[0])) console.log('  SIGNATURE2 NOT FOUND'); else s = s.replace(spec.sig2[0], spec.sig2[1]) }
  let n = 0; const miss = []
  for (const [a, b] of spec.reps) { const parts = s.split(a); if (parts.length === 1) { miss.push(a.slice(0, 40)); continue } n += parts.length - 1; s = parts.join(b) }
  wr(spec.f, s)
  console.log(spec.f, '-> replaced', n, '| not present:', miss.length)
  if (spec.f.includes('reportPdf')) console.log('  not present:', miss.join(' | '))
}

const mp = 'messages/en.json'
const en = JSON.parse(rd(mp).replace(/^\uFEFF/, ''))
en.auto = en.auto || {}
en.auto.pdf = { ...(en.auto.pdf || {}), ...DICT }
wr(mp, JSON.stringify(en, null, 2) + '\n')
console.log('added', Object.keys(DICT).length, 'keys to auto.pdf')