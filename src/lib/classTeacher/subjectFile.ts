import * as XLSX from 'xlsx'
import Papa from 'papaparse'

export const FORMAT_ID = 'edx-subject-scores'
export const FORMAT_VERSION = 1

export type CellStatus = 'present' | 'absent' | 'exempt' | 'withdrawn' | 'new'
export interface ComponentDef { name: string; max: number }
export interface GradeBand { min: number; max: number; grade: string; remark?: string }

export interface SubjectFileMeta {
  format: string
  version: number
  class: string
  school_level?: string
  session: string
  term: string
  subject_name: string
  subject_code?: string
  components: ComponentDef[]
  grading_fingerprint?: string
  exported_by?: string
  exported_at: string
  checksum: string
}

export interface SubjectFileRow {
  admission_no: string
  name: string
  components: Record<string, number | null>
  total: number | null
  percentage?: number | null
  grade?: string
  position?: number | null
  remark?: string
  status: CellStatus
}

const RESERVED = new Set(['#', 'admission no', 'admission_no', 'admission number', 'admission_number', 'student name', 'name', 'total', 'percentage', 'grade', 'position', 'remark', 'remarks', 'status'])
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase()
const num = (v: unknown): number | null => {
  if (v === '' || v === null || v === undefined) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
const STATUSES: CellStatus[] = ['present', 'absent', 'exempt', 'withdrawn', 'new']

export function fnv1a(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0')
}

export function gradingFingerprint(bands: GradeBand[]): string {
  const key = [...bands].sort((a, b) => b.min - a.min).map(b => `${b.grade}:${b.min}-${b.max}`).join(';')
  return fnv1a(key)
}

export function gradeFor(bands: GradeBand[], percentage: number): { grade: string; remark: string } {
  for (const b of bands) if (percentage >= b.min && percentage <= b.max) return { grade: b.grade, remark: b.remark ?? '' }
  return { grade: '', remark: '' }
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function contentChecksum(
  meta: Pick<SubjectFileMeta, 'class' | 'session' | 'term' | 'subject_name' | 'subject_code' | 'components'>,
  rows: SubjectFileRow[],
): Promise<string> {
  const names = meta.components.map(c => c.name)
  const body = [...rows]
    .sort((a, b) => a.admission_no.trim().toUpperCase().localeCompare(b.admission_no.trim().toUpperCase()))
    .map(r => [r.admission_no.trim().toUpperCase(), ...names.map(n => r.components[n] ?? ''), r.total ?? '', r.status].join('|'))
    .join('\n')
  const head = [meta.class, meta.session, meta.term, meta.subject_code || meta.subject_name, names.join(','), meta.components.map(c => c.max).join(',')].map(norm).join('~')
  return sha256Hex(head + '\n' + body)
}

function metaEntries(meta: SubjectFileMeta): [string, string][] {
  return [
    ['format', meta.format], ['version', String(meta.version)], ['class', meta.class], ['school_level', meta.school_level ?? ''],
    ['session', meta.session], ['term', meta.term], ['subject_name', meta.subject_name], ['subject_code', meta.subject_code ?? ''],
    ['components', JSON.stringify(meta.components)], ['grading_fingerprint', meta.grading_fingerprint ?? ''],
    ['exported_by', meta.exported_by ?? ''], ['exported_at', meta.exported_at], ['checksum', meta.checksum],
  ]
}

function headerFor(meta: SubjectFileMeta): string[] {
  return ['Admission No', 'Student Name', ...meta.components.map(c => c.name), 'Total', 'Percentage', 'Grade', 'Position', 'Remark', 'Status']
}

function dataRow(meta: SubjectFileMeta, r: SubjectFileRow): (string | number)[] {
  return [r.admission_no, r.name, ...meta.components.map(c => r.components[c.name] ?? ''), r.total ?? '', r.percentage ?? '', r.grade ?? '', r.position ?? '', r.remark ?? '', r.status]
}

export function buildWorkbook(meta: SubjectFileMeta, rows: SubjectFileRow[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet([headerFor(meta), ...rows.map(r => dataRow(meta, r))])
  XLSX.utils.book_append_sheet(wb, ws, 'Scores')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['key', 'value'], ...metaEntries(meta)]), 'Meta')
  return wb
}

export function buildCsv(meta: SubjectFileMeta, rows: SubjectFileRow[]): string {
  const lines: (string | number)[][] = metaEntries(meta).map(([k, v]) => ['#' + k, v])
  lines.push([], headerFor(meta), ...rows.map(r => dataRow(meta, r)))
  return Papa.unparse(lines)
}

export function fileBaseName(meta: Pick<SubjectFileMeta, 'class' | 'term' | 'subject_name'>): string {
  return [meta.subject_name, meta.class, meta.term].join('_').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

export interface ParsedSubjectFile {
  meta: Omit<SubjectFileMeta, 'checksum'> & { checksum?: string } | null
  rows: SubjectFileRow[]
  componentNames: string[]
  errors: string[]
}

function metaFromPairs(pairs: Record<string, string>): ParsedSubjectFile['meta'] {
  if (pairs.format !== FORMAT_ID) return null
  let components: ComponentDef[] = []
  try { components = JSON.parse(pairs.components || '[]') } catch { components = [] }
  return {
    format: pairs.format, version: Number(pairs.version) || 1, class: pairs.class ?? '', school_level: pairs.school_level || undefined,
    session: pairs.session ?? '', term: pairs.term ?? '', subject_name: pairs.subject_name ?? '', subject_code: pairs.subject_code || undefined,
    components, grading_fingerprint: pairs.grading_fingerprint || undefined, exported_by: pairs.exported_by || undefined,
    exported_at: pairs.exported_at ?? '', checksum: pairs.checksum || undefined,
  }
}

function rowsFromObjects(objs: Record<string, unknown>[], componentNames: string[]): SubjectFileRow[] {
  const out: SubjectFileRow[] = []
  for (const o of objs) {
    const get = (...keys: string[]) => {
      for (const k of Object.keys(o)) if (keys.includes(norm(k))) return o[k]
      return ''
    }
    const adm = String(get('admission no', 'admission_no', 'admission number', 'admission_number') ?? '').trim()
    const name = String(get('student name', 'name') ?? '').trim()
    if (!adm && !name) continue
    const components: Record<string, number | null> = {}
    for (const n of componentNames) {
      const key = Object.keys(o).find(k => norm(k) === norm(n))
      components[n] = key ? num(o[key]) : null
    }
    const st = norm(get('status')) as CellStatus
    out.push({
      admission_no: adm, name, components, total: num(get('total')), percentage: num(get('percentage')),
      grade: String(get('grade') ?? '').trim() || undefined, position: num(get('position')),
      remark: String(get('remark', 'remarks') ?? '').trim() || undefined, status: STATUSES.includes(st) ? st : 'present',
    })
  }
  return out
}

export function parseSubjectFile(data: ArrayBuffer, fileName: string): ParsedSubjectFile {
  const errors: string[] = []
  try {
    if (/\.csv$/i.test(fileName)) {
      const text = new TextDecoder('utf-8').decode(data).replace(/^\uFEFF/, '')
      const all = Papa.parse<string[]>(text, { skipEmptyLines: true }).data
      const pairs: Record<string, string> = {}
      const body: string[][] = []
      for (const r of all) {
        if (String(r[0] ?? '').startsWith('#')) pairs[String(r[0]).slice(1)] = String(r[1] ?? '')
        else body.push(r)
      }
      const meta = metaFromPairs(pairs)
      const header = body[0] ?? []
      const objs = body.slice(1).map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])))
      const componentNames = meta ? meta.components.map(c => c.name) : header.filter(h => !RESERVED.has(norm(h)))
      return { meta, rows: rowsFromObjects(objs, componentNames), componentNames, errors }
    }
    const wb = XLSX.read(new Uint8Array(data), { type: 'array' })
    const metaSheet = wb.Sheets['Meta']
    const pairs: Record<string, string> = {}
    if (metaSheet) for (const r of XLSX.utils.sheet_to_json<Record<string, unknown>>(metaSheet, { defval: '' })) pairs[String(r['key'])] = String(r['value'] ?? '')
    const meta = metaFromPairs(pairs)
    const sheet = wb.Sheets['Scores'] ?? wb.Sheets[wb.SheetNames[0]]
    const objs = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
    const header = objs.length ? Object.keys(objs[0]) : []
    const componentNames = meta ? meta.components.map(c => c.name) : header.filter(h => !RESERVED.has(norm(h)))
    return { meta, rows: rowsFromObjects(objs, componentNames), componentNames, errors }
  } catch (e) {
    errors.push('This file could not be read. Use an Excel or CSV file exported from Eduxellence.')
    return { meta: null, rows: [], componentNames: [], errors }
  }
}
export const DEFAULT_BANDS: GradeBand[] = [
  { min: 70, max: 100, grade: 'A', remark: 'Excellent' },
  { min: 60, max: 69, grade: 'B', remark: 'Very Good' },
  { min: 50, max: 59, grade: 'C', remark: 'Good' },
  { min: 45, max: 49, grade: 'D', remark: 'Pass' },
  { min: 40, max: 44, grade: 'E', remark: 'Below Pass' },
  { min: 0, max: 39, grade: 'F', remark: 'Fail' },
]