import { designByKey, fillWording } from './certificateDesigns'

export interface FieldDef { key: string; label: string; type: 'text' | 'image'; multiline?: boolean }

export const FIELD_DEFS: FieldDef[] = [
  { key: 'institution_name', label: 'Institution name', type: 'text' },
  { key: 'institution_address', label: 'Institution address', type: 'text' },
  { key: 'institution_motto', label: 'Motto', type: 'text' },
  { key: 'logo', label: 'Logo', type: 'image' },
  { key: 'title', label: 'Certificate title', type: 'text' },
  { key: 'student_name', label: 'Student full name', type: 'text' },
  { key: 'admission_number', label: 'Admission or matriculation number', type: 'text' },
  { key: 'wording', label: 'Award wording (full sentence)', type: 'text', multiline: true },
  { key: 'qualification', label: 'Qualification or class completed', type: 'text' },
  { key: 'programme', label: 'Programme', type: 'text' },
  { key: 'department', label: 'Department', type: 'text' },
  { key: 'faculty', label: 'Faculty', type: 'text' },
  { key: 'classification', label: 'Classification', type: 'text' },
  { key: 'session', label: 'Academic session', type: 'text' },
  { key: 'graduation_date', label: 'Graduation or award date', type: 'text' },
  { key: 'serial_number', label: 'Certificate serial number', type: 'text' },
  { key: 'reference', label: 'Verification reference', type: 'text' },
  { key: 'verification_qr', label: 'Verification QR code', type: 'image' },
  { key: 'seal', label: 'Official seal', type: 'image' },
  ...[1, 2, 3, 4].flatMap((i): FieldDef[] => [
    { key: `signature_${i}`, label: `Signature ${i}`, type: 'image' },
    { key: `signer_name_${i}`, label: `Signatory ${i} name`, type: 'text' },
    { key: `signer_title_${i}`, label: `Signatory ${i} title`, type: 'text' },
  ]),
]

export interface LayoutField {
  key: string
  x: number
  y: number
  w: number
  h: number
  fontFamily?: 'Helvetica' | 'Times' | 'Courier'
  fontSize?: number
  bold?: boolean
  italic?: boolean
  align?: 'left' | 'center' | 'right'
  color?: string
  lineHeight?: number
  dateFormat?: 'long' | 'short' | 'iso'
  prefix?: string
  visible?: boolean
}

export interface TemplateLayout {
  page: { width: number; height: number }
  fields: LayoutField[]
}

export function defaultField(key: string, page: { width: number; height: number }): LayoutField {
  const def = FIELD_DEFS.find(d => d.key === key)
  if (def?.type === 'image') {
    const w = key === 'logo' || key === 'seal' || key === 'verification_qr' ? 10 : 14
    const h = key.startsWith('signature_') ? 6 : (w * page.width) / page.height
    return { key, x: 10, y: 10, w, h: Math.round(h * 10) / 10 }
  }
  return {
    key, x: 10, y: 10, w: def?.multiline ? 60 : 40, h: def?.multiline ? 14 : 6,
    fontFamily: 'Helvetica', fontSize: 14, align: 'left', color: '#111111', lineHeight: 1.2,
  }
}

export function pdfFont(family: string | undefined, bold?: boolean, italic?: boolean): string {
  if (family === 'Times') return bold && italic ? 'Times-BoldItalic' : bold ? 'Times-Bold' : italic ? 'Times-Italic' : 'Times-Roman'
  const base = family === 'Courier' ? 'Courier' : 'Helvetica'
  return bold && italic ? `${base}-BoldOblique` : bold ? `${base}-Bold` : italic ? `${base}-Oblique` : base
}

export function fmtDate(v: unknown, f?: 'long' | 'short' | 'iso'): string {
  if (!v) return ''
  const d = new Date(String(v))
  if (Number.isNaN(d.getTime())) return String(v)
  if (f === 'iso') return d.toISOString().slice(0, 10)
  if (f === 'short') return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

interface DocLike { reference: string; issued_at: string | null }

export function textValue(key: string, snap: Record<string, any>, doc: DocLike, f?: LayoutField): string {
  const design = designByKey(snap.design)
  const sg = (i: number): any => (Array.isArray(snap.signatories) ? snap.signatories[i - 1] : undefined) ?? {}
  switch (key) {
    case 'institution_name': return String(snap.institution ?? '')
    case 'institution_address': return String(snap.address ?? '')
    case 'institution_motto': return String(snap.motto ?? '')
    case 'title': return String(snap.title || design.title)
    case 'student_name': return String(snap.name ?? '')
    case 'admission_number': return String(snap.admission_number ?? '')
    case 'wording': return `${fillWording(String(snap.wording || design.wording), snap)}${snap.session ? ` in the ${snap.session} academic session` : ''}.`
    case 'qualification': return String(snap.qualification ?? snap.class ?? '')
    case 'programme': return String(snap.programme ?? snap.class ?? '')
    case 'department': return String(snap.department ?? '')
    case 'faculty': return String(snap.faculty ?? '')
    case 'classification': return String(snap.classification ?? '')
    case 'session': return String(snap.session ?? '')
    case 'graduation_date': return fmtDate(snap.graduated_on || doc.issued_at, f?.dateFormat)
    case 'serial_number': return snap.serial_number === 'PREVIEW' ? 'CERT/0000/00000' : String(snap.serial_number ?? '')
    case 'reference': return doc.reference
    default: {
      const m = /^signer_(name|title)_(\d)$/.exec(key)
      if (!m) return ''
      const s = sg(Number(m[2]))
      return m[1] === 'name' ? String(s.name ?? '') : String(s.title || s.role || '')
    }
  }
}

export function fitFontSize(text: string, fs: number, wPt: number, hPt: number, multiline: boolean, lh: number, family?: string): number {
  const cw = family === 'Courier' ? 0.62 : family === 'Times' ? 0.5 : 0.56
  let size = fs
  for (let i = 0; i < 60; i++) {
    const lines = multiline ? Math.max(1, Math.ceil((text.length * size * cw) / Math.max(wPt, 1))) : 1
    const fitsW = multiline ? true : text.length * size * cw <= wPt
    const fitsH = lines * size * lh <= hPt
    if (fitsW && fitsH) return size
    size -= 0.5
    if (size <= 5) return 5
  }
  return size
}

export const SAMPLE_SNAPSHOT: Record<string, any> = {
  name: 'ADEBAYO Chidinma Grace', admission_number: 'ADM/2020/0451', class: 'Senior Secondary 3', session: '2025/2026',
  graduated_on: '2026-07-18', qualification: 'Senior Secondary School Certificate', programme: 'Science', department: 'Department of Sciences',
  faculty: 'Faculty of Science', classification: 'Second Class Upper', institution: 'Sample Institution', address: '12 Example Road, Sample City',
  motto: 'Excellence in all things', design: 'k12_general', title: 'Certificate of Graduation', wording: 'has completed the requirements of {class} and graduated',
  serial_number: 'CERT/2026/00001',
  signatories: [{ name: 'Mrs A. Example', role: 'Principal', title: 'Principal' }, { name: 'Mr B. Sample', role: 'Registrar', title: 'Registrar' }],
}
