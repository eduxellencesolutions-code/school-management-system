import { fmtDate, type LayoutField, type TemplateLayout } from './certificateFields'

export interface TableRegion { x: number; w: number; first_top: number; cont_top: number; bottom_margin: number; font_size?: number }
export interface TranscriptLayout extends TemplateLayout { table: TableRegion }
export interface TFieldDef { key: string; label: string; type: 'text' | 'image' }

export const TRANSCRIPT_FIELD_DEFS: TFieldDef[] = [
  { key: 'logo', label: 'Logo', type: 'image' },
  { key: 'institution_name', label: 'Institution name', type: 'text' },
  { key: 'institution_address', label: 'Institution address', type: 'text' },
  { key: 'institution_motto', label: 'Motto', type: 'text' },
  { key: 'transcript_title', label: 'Transcript title', type: 'text' },
  { key: 'student_name', label: 'Student full name', type: 'text' },
  { key: 'admission_number', label: 'Admission number', type: 'text' },
  { key: 'class_name', label: 'Class', type: 'text' },
  { key: 'date_of_birth', label: 'Date of birth', type: 'text' },
  { key: 'enrollment_date', label: 'Date of admission', type: 'text' },
  { key: 'status_line', label: 'Status (graduated or current)', type: 'text' },
  { key: 'reference', label: 'Verification reference', type: 'text' },
  { key: 'serial_number', label: 'Serial number', type: 'text' },
  { key: 'issue_date', label: 'Date of issue', type: 'text' },
  { key: 'running_header', label: 'Running header (pages after the first)', type: 'text' },
  { key: 'page_number', label: 'Page number (Page x of y)', type: 'text' },
]

export const DEFAULT_TABLE: TableRegion = { x: 6, w: 88, first_top: 38, cont_top: 8, bottom_margin: 8, font_size: 9 }

export const TRANSCRIPT_LABELS: Record<string, { title: string; mark: string | null }> = {
  official: { title: 'OFFICIAL ACADEMIC TRANSCRIPT', mark: null },
  student_copy: { title: 'STUDENT COPY - ACADEMIC TRANSCRIPT', mark: 'STUDENT COPY' },
  provisional: { title: 'PROVISIONAL ACADEMIC TRANSCRIPT', mark: 'PROVISIONAL' },
}

export function defaultTranscriptField(key: string, page: { width: number; height: number }): LayoutField {
  const def = TRANSCRIPT_FIELD_DEFS.find(d => d.key === key)
  if (def?.type === 'image') return { key, x: 6, y: 4, w: 10, h: Math.round(((10 * page.width) / page.height) * 10) / 10 }
  if (key === 'page_number') return { key, x: 40, y: 94, w: 20, h: 3, fontFamily: 'Helvetica', fontSize: 8, align: 'center', color: '#444444', lineHeight: 1.2 }
  if (key === 'running_header') return { key, x: 6, y: 3, w: 88, h: 3, fontFamily: 'Helvetica', fontSize: 8, align: 'left', color: '#444444', lineHeight: 1.2 }
  return { key, x: 10, y: 10, w: 40, h: 4, fontFamily: 'Helvetica', fontSize: 11, align: 'left', color: '#111111', lineHeight: 1.2 }
}

export function transcriptText(key: string, snap: Record<string, any>, doc: { reference: string; issued_at: string | null }, f?: LayoutField): string {
  const lab = TRANSCRIPT_LABELS[String(snap.label)] ?? TRANSCRIPT_LABELS.official
  const grad = snap.graduation as any
  const df = f?.dateFormat ?? 'long'
  switch (key) {
    case 'institution_name': return String(snap.institution ?? '')
    case 'institution_address': return String(snap.address ?? '')
    case 'institution_motto': return String(snap.motto ?? '')
    case 'transcript_title': return lab.title
    case 'student_name': return String(snap.name ?? '')
    case 'admission_number': return String(snap.admission_number ?? '')
    case 'class_name': return String(snap.class ?? '')
    case 'date_of_birth': return fmtDate(snap.date_of_birth, df)
    case 'enrollment_date': return fmtDate(snap.enrollment_date, df)
    case 'status_line': return grad ? `Graduated ${fmtDate(grad.graduated_on, df)}` : String(snap.learner_status ?? '')
    case 'reference': return doc.reference
    case 'serial_number': return snap.serial_number === 'PREVIEW' ? 'TRN/0000/00000' : String(snap.serial_number ?? '')
    case 'issue_date': return fmtDate(doc.issued_at, df)
    case 'running_header': return `${snap.name ?? ''}  |  ${doc.reference}`
    case 'page_number': return `${f?.prefix ?? 'Page '}1 of 3`
    default: return ''
  }
}

const SUBJECTS = ['English Language', 'Mathematics', 'Biology', 'Chemistry', 'Physics', 'Economics', 'Government', 'Literature', 'Civic Education', 'Computer Studies', 'Geography', 'Agricultural Science']
export const SAMPLE_TRANSCRIPT: Record<string, any> = {
  doc_kind: 'transcript', label: 'official', name: 'ADEBAYO Chidinma Grace', admission_number: 'ADM/2020/0451', date_of_birth: '2009-03-14', enrollment_date: '2020-09-14',
  class: 'Senior Secondary 3', learner_status: 'Active', institution: 'Sample Institution', address: '12 Example Road, Sample City', serial_number: 'TRN/2026/00001',
  history: ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'].map((c, i) => ({ session: `${2020 + i}/${2021 + i}`, term: 'Third Term', class: c, average: 68 + i, position: 5 - Math.min(i, 3), status: 'Promoted', promoted_to: null })),
  terms: [0, 1, 2, 3, 4, 5].map(i => ({
    session_name: `${2020 + Math.floor(i / 1)}/${2021 + i}`, term_name: 'Third Term', class_name: ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'][i], average: 70 + i, position: 4, class_size: 38,
    subjects: SUBJECTS.map((s, j) => ({ name: s, total: 60 + ((i + j) % 30), max_score: 100, percentage: 60 + ((i + j) % 30), grade: 'B', remark: 'Good' })),
    overall_total: 840, percentage: 70 + i, grade: 'B',
  })),
  missing_terms: [],
  signatories: [{ name: 'Mrs A. Example', title: 'Principal' }, { name: 'Mr B. Sample', title: 'Registrar' }],
}
