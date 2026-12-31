'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { generateLearnerCSVTemplate, cn } from '@/lib/utils'
import { gateText } from '@/lib/subscription/gateText'
import { Upload, Download, CheckCircle2, XCircle, AlertCircle, Loader2 } from 'lucide-react'
import { importStudents } from './actions'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { useTranslations as useTx } from 'next-intl'

interface CSVRow {
  first_name: string
  last_name: string
  other_names?: string
  admission_number?: string
  gender?: string
  date_of_birth?: string
  guardian_name?: string
  guardian_phone?: string
  email?: string
}

interface ParsedRow extends CSVRow {
  _row: number
  _errors: string[]
  _status: 'valid' | 'error' | 'duplicate'
}

interface Group { id: string; name: string }

// Excel stores dates as serial numbers (days since 1899-12-30) when the
// cell wasn't explicitly formatted/read as text. xlsx's sheet_to_json can
// hand these back as raw numeric strings instead of ISO dates — this
// converts either a serial number or an already-valid date string into
// YYYY-MM-DD, and returns null if it's neither.
function normalizeDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null

  const str = String(value).trim()

  // Excel serial date (all digits, no separators)
  if (/^\d+(\.\d+)?$/.test(str)) {
    const serial = Number(str)
    // Excel's epoch is 1899-12-30; also correct for Excel's fictitious
    // Feb 29, 1900 leap-year bug by using the standard offset of 25569
    // days between the Excel epoch and the Unix epoch.
    const utcDays = serial - 25569
    const utcMs = utcDays * 86400 * 1000
    const date = new Date(utcMs)
    if (isNaN(date.getTime())) return null
    return date.toISOString().split('T')[0]
  }

  // Already a normal date string (e.g. "2015-03-12", "12/03/2015")
  const parsed = new Date(str)
  if (isNaN(parsed.getTime())) return null
  return parsed.toISOString().split('T')[0]
}

export default function ImportStudentsPage() {
  const tx = useTx('auto.dashboardStudentsImportPage')
  const router = useRouter()
  const tg = useTranslations('gate')
  const supabase = createClient()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [groups, setGroups] = useState<Group[]>([])
  const [selectedGroup, setSelectedGroup] = useState('')
  const [parsed, setParsed] = useState<ParsedRow[]>([])
  const [importing, setImporting] = useState(false)
  const [importResults, setImportResults] = useState<{ success: number; failed: number } | null>(null)
  const [dragOver, setDragOver] = useState(false)

  // ✅ FIXED: Added dependency array and solo teacher branch
  useEffect(() => {
    async function load() {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) return

      const { data: profile } = await supabase
        .from('users').select('organization_id').eq('id', user.id).single()

      let query = supabase
        .from('groups')
        .select('id, name')
        .eq('is_active', true)
        .order('name')

      if (profile?.organization_id) {
        // ✅ Institution: filter by organization_id
        query = query.eq('organization_id', profile.organization_id)
      } else {
        // ✅ Solo teacher: filter by instructor_id
        query = query.eq('instructor_id', user.id)
      }

      const { data: grps } = await query
      setGroups(grps ?? [])
    }
    load()
  }, [supabase])

  function downloadTemplate() {
    const csv = generateLearnerCSVTemplate()
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'students_import_template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  function validateRow(row: CSVRow, index: number): ParsedRow {
    const errors: string[] = []
    if (!row.first_name?.trim()) errors.push('first_name required')
    if (!row.last_name?.trim()) errors.push('last_name required')
    if (row.gender && !['M', 'F', 'Other', 'male', 'female', 'm', 'f'].includes(row.gender.toLowerCase())) {
      errors.push('gender must be M, F, or Other')
    }
    if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      errors.push('invalid email')
    }

    const normalizedDob = row.date_of_birth ? normalizeDate(row.date_of_birth) : null
    if (row.date_of_birth && !normalizedDob) {
      errors.push('invalid date_of_birth — could not parse')
    }

    const normalizedGender = row.gender
      ? (['m', 'male'].includes(row.gender.toLowerCase()) ? 'M'
        : ['f', 'female'].includes(row.gender.toLowerCase()) ? 'F' : 'Other')
      : undefined

    return {
      ...row,
      gender: normalizedGender,
      date_of_birth: normalizedDob ?? undefined,
      _row: index + 2,
      _errors: errors,
      _status: errors.length > 0 ? 'error' : 'valid',
    }
  }

  function processRows(rows: CSVRow[]) {
    if (rows.length === 0) { toast.error(tx('fileIsEmpty')); return }
    if (rows.length > 500) { toast.error(tx('maximum500StudentsPerImport')); return }

    const admNums = rows.map(r => r.admission_number).filter(Boolean)
    const dupSet = new Set(admNums.filter((v, i, a) => a.indexOf(v) !== i))

    const validated = rows.map((row, i) => {
      const v = validateRow(row, i)
      if (row.admission_number && dupSet.has(row.admission_number)) {
        v._status = 'duplicate'
        v._errors.push('duplicate admission number in file')
      }
      return v
    })

    setParsed(validated)
    toast.success(`${validated.length} rows parsed`)
  }

  function handleFile(file: File) {
    const name = file.name.toLowerCase()

    // ── Excel ──────────────────────────────────────────────
    if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      const reader = new FileReader()
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target?.result as ArrayBuffer)
          const wb = XLSX.read(data, { type: 'array' })
          const ws = wb.Sheets[wb.SheetNames[0]]
          const rows = XLSX.utils.sheet_to_json<CSVRow>(ws, { defval: '' })
          processRows(rows)
        } catch {
          toast.error(tx('failedToParseExcelFile'))
        }
      }
      reader.readAsArrayBuffer(file)
      return
    }

    // ── CSV ────────────────────────────────────────────────
    if (name.endsWith('.csv')) {
      Papa.parse<CSVRow>(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => processRows(results.data),
        error: () => toast.error(tx('failedToParseCsvFile')),
      })
      return
    }

    toast.error(tx('pleaseUploadACsvXlsx'))
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  async function runImport() {
    if (!selectedGroup) { toast.error(tx('selectAClassFirst')); return }
    const validRows = parsed.filter(r => r._status === 'valid')
    if (validRows.length === 0) { toast.error(tx('noValidRowsToImport')); return }

    setImporting(true)

    const result = await importStudents(
      selectedGroup,
      validRows.map(r => ({
        first_name: r.first_name, last_name: r.last_name, other_names: r.other_names,
        admission_number: r.admission_number, gender: r.gender, date_of_birth: r.date_of_birth,
        guardian_name: r.guardian_name, guardian_phone: r.guardian_phone, email: r.email,
      })),
    )
    setImporting(false)
    if (!result.success) {
      toast.error(gateText(tg, result) || result.error || tx('importFailed'))
      return
    }

    setImportResults({ success: result.imported, failed: result.failed })
    if (result.imported > 0) {
      toast.success(`${result.imported} student${result.imported !== 1 ? 's' : ''} imported!`)
    }
    if (result.failed > 0) {
      toast.error(`${result.failed} row${result.failed !== 1 ? 's' : ''} failed`)
    }

    router.refresh()
  }

  const validCount = parsed.filter(r => r._status === 'valid').length
  const errorCount = parsed.filter(r => r._status === 'error').length
  const dupCount   = parsed.filter(r => r._status === 'duplicate').length

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/students" className="text-ink-muted hover:text-ink">{tx('students')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{tx('import')}</span>
      </div>

      <div>
        <h1 className="page-title mb-1">{tx('importStudents')}</h1>
        <p className="page-subtitle">{tx('uploadACsvOrExcel')}</p>
      </div>

      {/* Step 1 */}
      <div className="card p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-5 h-5 rounded-full bg-brand-500 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">1</span>
              <h2 className="font-semibold text-sm text-ink">{tx('downloadTheTemplate')}</h2>
            </div>
            <p className="text-xs text-ink-muted ml-7">
              {tx('requiredColumns')} <code>{tx('firstName')}</code>, <code>{tx('lastName')}</code>{tx('optional')} <code>{tx('otherNames')}</code>, <code>{tx('admissionNumber')}</code>, <code>{tx('gender')}</code>, <code>{tx('dateOfBirth')}</code>, <code>{tx('guardianName')}</code>, <code>{tx('guardianPhone')}</code>, <code>{tx('email')}</code>.
            </p>
          </div>
          <button onClick={downloadTemplate} className="btn-secondary btn-sm btn shrink-0">
            <Download size={13} /> {tx('downloadTemplate')}
          </button>
        </div>
      </div>

      {/* Step 2 */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="w-5 h-5 rounded-full bg-brand-500 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">2</span>
          <h2 className="font-semibold text-sm text-ink">{tx('selectDestinationClass')}</h2>
        </div>
        <select className="input max-w-xs ml-7" value={selectedGroup} onChange={e => setSelectedGroup(e.target.value)}>
          <option value="">{tx('selectClass')}</option>
          {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </div>

      {/* Step 3 */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="w-5 h-5 rounded-full bg-brand-500 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">3</span>
          <h2 className="font-semibold text-sm text-ink">{tx('uploadYourFile')}</h2>
        </div>

        <div
          className={cn(
            'ml-7 border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
            dragOver ? 'border-brand-400 bg-brand-50' : 'border-surface-200 hover:border-brand-300 hover:bg-surface-50'
          )}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <Upload size={24} className="mx-auto mb-2 text-ink-faint" />
          <p className="text-sm font-medium text-ink mb-1">{tx('dropYourFileHereOr')}</p>
          <p className="text-xs text-ink-muted">{tx('accepts')} <strong>{tx('csv')}</strong>, <strong>{tx('xlsx')}</strong>, <strong>{tx('xls')}</strong> {tx('max500Students')}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={onFileChange}
          />
        </div>
      </div>

      {/* Preview */}
      {parsed.length > 0 && (
        <div className="card overflow-hidden">
          <div className="card-header flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h2 className="font-semibold text-sm text-ink">{tx('preview')} {parsed.length} {tx('rows')}</h2>
              <span className="badge badge-green">{validCount} {tx('valid')}</span>
              {errorCount > 0 && <span className="badge badge-red">{errorCount} {tx('errors')}</span>}
              {dupCount > 0 && <span className="badge badge-amber">{dupCount} {tx('duplicates')}</span>}
            </div>
            <button
              onClick={runImport}
              disabled={importing || validCount === 0 || !selectedGroup}
              className="btn-primary btn-sm btn"
            >
              {importing
                ? <><Loader2 size={12} className="animate-spin" /> {tx('importing')}</>
                : <><Upload size={12} /> {tx('import')} {validCount} {tx('student')}{validCount !== 1 ? 's' : ''}</>
              }
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{tx('row')}</th><th>{tx('status')}</th><th>{tx('lastName2')}</th><th>{tx('firstName2')}</th>
                  <th>{tx('admNo')}</th><th>{tx('gender2')}</th><th>{tx('guardianPhone2')}</th><th>{tx('issues')}</th>
                </tr>
              </thead>
              <tbody>
                {parsed.slice(0, 100).map((row) => (
                  <tr key={row._row} className={cn(
                    row._status === 'error'     && 'bg-red-50',
                    row._status === 'duplicate' && 'bg-amber-50',
                  )}>
                    <td className="text-xs text-ink-muted font-mono">{row._row}</td>
                    <td>
                      {row._status === 'valid'
                        ? <CheckCircle2 size={14} className="text-green-500" />
                        : row._status === 'duplicate'
                        ? <AlertCircle size={14} className="text-amber-500" />
                        : <XCircle size={14} className="text-red-500" />
                      }
                    </td>
                    <td className="font-medium">{row.last_name}</td>
                    <td>{row.first_name}</td>
                    <td className="font-mono text-xs">{row.admission_number ?? '—'}</td>
                    <td>{row.gender ?? '—'}</td>
                    <td>{row.guardian_phone ?? '—'}</td>
                    <td className="text-xs text-red-600">{row._errors.join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {parsed.length > 100 && (
              <div className="px-4 py-2 text-xs text-ink-muted bg-surface-50 border-t border-surface-200">
                {tx('showingFirst100Of')} {parsed.length} {tx('rowsAllValidRowsWill')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Result */}
      {importResults && (
        <div className={cn(
          'card p-5 flex items-center gap-4',
          importResults.failed === 0 ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'
        )}>
          <CheckCircle2 size={24} className="text-green-500 shrink-0" />
          <div>
            <p className="font-semibold text-ink">{importResults.success} {tx('studentsImportedSuccessfully')}</p>
            {importResults.failed > 0 && (
              <p className="text-sm text-amber-700">{importResults.failed} {tx('row2')}{importResults.failed !== 1 ? 's' : ''} {tx('failedCheckTheServerLogs')}</p>
            )}
          </div>
          <Link href={`/students?class=${selectedGroup}`} className="btn-primary btn-sm btn ml-auto">
            {tx('viewStudents')}
          </Link>
        </div>
      )}
    </div>
  )
}
