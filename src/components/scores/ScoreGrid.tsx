'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { Download, CheckCircle2, Loader2 } from 'lucide-react'
import * as XLSX from 'xlsx'
import Papa from 'papaparse'
import { buildWorkbook, buildCsv, contentChecksum, gradingFingerprint, gradeFor, fileBaseName, DEFAULT_BANDS, FORMAT_ID, FORMAT_VERSION, type SubjectFileMeta, type SubjectFileRow } from '@/lib/classTeacher/subjectFile'
import { useTranslations as useTx } from 'next-intl'

interface Learner { id: string; first_name: string; last_name: string; admission_number?: string }
interface Component { id: string; name: string; max_score: number; sequence: number }
interface Subject { id: string; name: string; code?: string }
interface ScoreMap { [learnerId: string]: { [componentId: string]: { value: number | null; status: 'idle' | 'saving' | 'saved' | 'error' } } }

interface Props {
  groupId: string
  subjectId: string
  learners: Learner[]
  components: Component[]
  subject: Subject
  existingScores: { learner_id: string; component_id: string; score: number | null }[]
  canImport?: boolean
  termId: string
  readOnly?: boolean
  groupName?: string
  termName?: string | null
  sessionName?: string | null
}

export default function ScoreGrid({ groupId, subjectId, learners, components, subject, existingScores, canImport = false, termId, readOnly = false, groupName = '', termName = '', sessionName = '' }: Props) {
  const tx = useTx('auto.componentsScoresScoreGrid')
  const t = useTranslations('grid')
  const supabase = createClient()
  const [scores, setScores] = useState<ScoreMap>(() => {
    const map: ScoreMap = {}
    for (const l of learners) {
      map[l.id] = {}
      for (const c of components) {
        const existing = existingScores.find(s => s.learner_id === l.id && s.component_id === c.id)
        map[l.id][c.id] = { value: existing?.score ?? null, status: 'idle' }
      }
    }
    return map
  })

  const sortedComponents = [...components].sort((a, b) => a.sequence - b.sequence)

  const saveScore = useCallback(async (learnerId: string, componentId: string, value: number | null) => {
    setScores(prev => ({
      ...prev,
      [learnerId]: { ...prev[learnerId], [componentId]: { value, status: 'saving' } },
    }))

    const component = components.find(c => c.id === componentId)
    if (component && value !== null && value > component.max_score) {
      setScores(prev => ({
        ...prev,
        [learnerId]: { ...prev[learnerId], [componentId]: { value, status: 'error' } },
      }))
      toast.error(t('exceeds', { max: component.max_score }))
      return
    }

    const { data: userData } = await supabase.auth.getUser()
    const { error } = await supabase.from('scores').upsert({
      learner_id: learnerId,
      subject_id: subjectId,
      component_id: componentId,
      term_id: termId,
      score: value,
      entered_by: userData.user?.id,
    }, { onConflict: 'learner_id,subject_id,component_id,term_id' })

    setScores(prev => ({
      ...prev,
      [learnerId]: {
        ...prev[learnerId],
        [componentId]: { value, status: error ? 'error' : 'saved' },
      },
    }))

    if (error) toast.error(t('saveFailed'))
  }, [supabase, subjectId, components, termId, t])

  // Per-cell debounce with individual timeouts
  const timeoutRefs = useRef<Record<string, NodeJS.Timeout>>({})

  const debouncedSave = useCallback((learnerId: string, componentId: string, value: number | null) => {
    const key = `${learnerId}-${componentId}`
    if (timeoutRefs.current[key]) {
      clearTimeout(timeoutRefs.current[key])
    }
    timeoutRefs.current[key] = setTimeout(() => {
      saveScore(learnerId, componentId, value)
      delete timeoutRefs.current[key]
    }, 600)
  }, [saveScore])

  useEffect(() => {
    return () => {
      // Cancel all pending saves when the component unmounts (subject switch)
      Object.values(timeoutRefs.current).forEach(clearTimeout)
      timeoutRefs.current = {}
    }
  }, [])

  function handleChange(learnerId: string, componentId: string, raw: string) {
    if (readOnly) return
    const value = raw === '' ? null : parseFloat(raw)
    setScores(prev => ({
      ...prev,
      [learnerId]: { ...prev[learnerId], [componentId]: { value, status: 'idle' } },
    }))
    debouncedSave(learnerId, componentId, value)
  }

  function getRowTotal(learnerId: string): number {
    return Object.values(scores[learnerId] ?? {}).reduce((sum, cell) => sum + (cell.value ?? 0), 0)
  }

  function getMaxTotal(): number {
    return sortedComponents.reduce((sum, c) => sum + c.max_score, 0)
  }

  // Export headers stay in English on purpose: the importer matches 'Admission No'.
  function exportToExcel() {
    const rows = learners.map((l, i) => {
      const row: Record<string, unknown> = {
        '#': i + 1,
        'Admission No': l.admission_number ?? '',
        'Student Name': `${l.last_name} ${l.first_name}`,
      }
      for (const c of sortedComponents) {
        row[c.name] = scores[l.id]?.[c.id]?.value ?? ''
      }
      row['Total'] = getRowTotal(l.id)
      return row
    })

    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, subject.name.slice(0, 31))
    XLSX.writeFile(wb, `${subject.name}_scores.xlsx`)
    toast.success(t('excelDownloaded'))
  }

  async function exportStandard(kind: 'xlsx' | 'csv') {
    if (!groupName || !termName) { toast.error(tx('classOrTermIsMissing')); return }
    const maxTotal = getMaxTotal()
    const built = learners.map(l => {
      const comps: Record<string, number | null> = {}
      let any = false
      for (const c of sortedComponents) {
        const v = scores[l.id]?.[c.id]?.value ?? null
        comps[c.name] = v
        if (v !== null) any = true
      }
      const total = any ? getRowTotal(l.id) : null
      const pct = total !== null && maxTotal > 0 ? Math.round((total / maxTotal) * 1000) / 10 : null
      const g = pct !== null ? gradeFor(DEFAULT_BANDS, Math.round(pct)) : { grade: '', remark: '' }
      return { l, comps, total, pct, g }
    })
    const ranked = built.filter(b => b.total !== null).map(b => b.total as number).sort((a, b) => b - a)
    const rows: SubjectFileRow[] = built.map(b => ({
      admission_no: b.l.admission_number ?? '',
      name: `${b.l.last_name} ${b.l.first_name}`,
      components: b.comps,
      total: b.total,
      percentage: b.pct,
      grade: b.g.grade,
      position: b.total !== null ? ranked.indexOf(b.total) + 1 : null,
      remark: b.g.remark,
      status: 'present',
    }))
    const baseMeta = {
      class: groupName, session: sessionName ?? '', term: termName,
      subject_name: subject.name, subject_code: subject.code ?? undefined,
      components: sortedComponents.map(c => ({ name: c.name, max: c.max_score })),
    }
    const checksum = await contentChecksum(baseMeta, rows)
    const meta: SubjectFileMeta = {
      format: FORMAT_ID, version: FORMAT_VERSION, ...baseMeta,
      grading_fingerprint: gradingFingerprint(DEFAULT_BANDS), exported_at: new Date().toISOString(), checksum,
    }
    const base = fileBaseName(meta)
    if (kind === 'xlsx') {
      XLSX.writeFile(buildWorkbook(meta, rows), `${base}.xlsx`)
    } else {
      const blob = new Blob(['\uFEFF' + buildCsv(meta, rows)], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `${base}.csv`; a.click()
      URL.revokeObjectURL(url)
    }
    toast.success(t('excelDownloaded'))
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const loadingToast = toast.loading(t('processing'))

    try {
      const rows: any[] = await new Promise((resolve, reject) => {
        if (file.name.endsWith('.csv')) {
          file.text().then(txt => { const clean = txt.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => !l.startsWith('#')).join('\n'); Papa.parse(clean, { header: true, skipEmptyLines: true, complete: r => resolve(r.data as any[]), error: reject }) }).catch(reject)
        } else {
          const reader = new FileReader()
          reader.onload = ev => {
            const wb = XLSX.read(new Uint8Array(ev.target?.result as ArrayBuffer), { type: 'array' })
            resolve(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }))
          }
          reader.readAsArrayBuffer(file)
        }
      })

      let matched = 0
      let unmatched = 0
      let invalidScores = 0

      for (const row of rows as any[]) {
        const admNo = row['Admission No'] ?? row['admission_number']
        const learner = learners.find(l => l.admission_number === admNo)
        if (!learner) {
          unmatched++
          continue
        }

        for (const c of sortedComponents) {
          // Exact match on component name (CA1, CA2, Exam)
          const key = Object.keys(row).find(k => k === c.name)
          if (!key) continue

          const raw = row[key]
          if (raw === '' || raw === undefined || raw === null) continue

          const value = parseFloat(raw)
          if (isNaN(value)) {
            invalidScores++
            continue
          }

          if (value > c.max_score) {
            invalidScores++
            continue
          }

          matched++
          handleChange(learner.id, c.id, String(value))
        }
      }

      toast.dismiss(loadingToast)
      const parts = [t('imported', { count: matched })]
      if (unmatched > 0) parts.push(t('unmatched', { count: unmatched }))
      if (invalidScores > 0) parts.push(t('invalid', { count: invalidScores }))
      toast.success(parts.join(', '))

      e.target.value = ''
    } catch (error) {
      toast.dismiss(loadingToast)
      console.error('Import error:', error)
      toast.error(t('importFailed'))
    }
  }

  const allSaved = Object.values(scores).every(s => Object.values(s).every(c => c.status !== 'saving'))

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold text-ink">{subject.name}</h2>
          {subject.code && <span className="badge badge-gray">{subject.code}</span>}
        </div>
        <div className="flex items-center gap-2">
          <div className={cn(
            'flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded',
            allSaved ? 'text-green-700 bg-green-50' : 'text-amber-700 bg-amber-50'
          )}>
            {allSaved
              ? <><CheckCircle2 size={12} /> {t('allSaved')}</>
              : <><Loader2 size={12} className="animate-spin" /> {t('saving')}</>
            }
          </div>
          {canImport && !readOnly && (
            <label className="btn-secondary btn-sm btn cursor-pointer">
              <Download size={13} /> {t('import')}
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={handleImportFile}
              />
            </label>
          )}
          <button onClick={() => exportStandard('xlsx')} className="btn-secondary btn-sm btn">
            <Download size={13} /> {t('exportExcel')}</button><button onClick={() => exportStandard('csv')} className="btn-secondary btn-sm btn"><Download size={13} /> CSV
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-200 bg-surface-50">
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider w-8">#</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider min-w-[160px]">{t('student')}</th>
                {sortedComponents.map(c => (
                  <th key={c.id} className="px-3 py-3 text-center text-xs font-semibold text-ink-muted uppercase tracking-wider min-w-[80px]">
                    <div>{c.name}</div>
                    <div className="text-[10px] font-normal text-ink-faint">/{c.max_score}</div>
                  </th>
                ))}
                <th className="px-4 py-3 text-center text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('total')}</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-ink-muted uppercase tracking-wider">%</th>
              </tr>
            </thead>
            <tbody>
              {learners.map((learner, i) => {
                const total = getRowTotal(learner.id)
                const maxTotal = getMaxTotal()
                const pct = maxTotal > 0 ? (total / maxTotal) * 100 : 0

                return (
                  <tr key={learner.id} className="border-b border-surface-200 hover:bg-surface-50/50 transition-colors">
                    <td className="px-4 py-2 text-xs text-ink-muted">{i + 1}</td>
                    <td className="px-4 py-2">
                      <div className="font-medium text-ink text-sm">{learner.last_name} {learner.first_name}</div>
                      {learner.admission_number && (
                        <div className="text-[11px] text-ink-faint font-mono">{learner.admission_number}</div>
                      )}
                    </td>
                    {sortedComponents.map(c => {
                      const cell = scores[learner.id]?.[c.id]
                      return (
                        <td key={c.id} className="px-2 py-2">
                          <input
                            type="number"
                            min={0}
                            max={c.max_score}
                            step="0.5"
                            disabled={readOnly}
                            value={cell?.value ?? ''}
                            onChange={e => handleChange(learner.id, c.id, e.target.value)}
                            className={cn(
                              'score-cell',
                              cell?.status === 'saved'  && 'saved',
                              cell?.status === 'saving' && 'saving',
                              cell?.status === 'error'  && 'error',
                            )}
                            placeholder="-"
                          />
                        </td>
                      )
                    })}
                    <td className="px-4 py-2 text-center font-semibold text-ink text-sm font-mono">
                      {total > 0 ? total : '-'}
                    </td>
                    <td className="px-4 py-2 text-center">
                      <span className={cn(
                        'text-xs font-semibold px-1.5 py-0.5 rounded',
                        pct >= 70 ? 'bg-green-100 text-green-700' :
                        pct >= 50 ? 'bg-amber-100 text-amber-700' :
                        pct >= 40 ? 'bg-orange-100 text-orange-700' :
                        total > 0 ? 'bg-red-100 text-red-700' : 'text-ink-faint'
                      )}>
                        {total > 0 ? `${pct.toFixed(0)}%` : '-'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            {/* Footer: column averages */}
            <tfoot>
              <tr className="bg-surface-50 border-t-2 border-surface-200">
                <td colSpan={2} className="px-4 py-2 text-xs font-semibold text-ink-muted uppercase">
                  {t('classAverage')}
                </td>
                {sortedComponents.map(c => {
                  const vals = learners
                    .map(l => scores[l.id]?.[c.id]?.value)
                    .filter((v): v is number => v !== null && v !== undefined)
                  const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null
                  return (
                    <td key={c.id} className="px-2 py-2 text-center text-xs font-semibold text-ink font-mono">
                      {avg !== null ? avg.toFixed(1) : '-'}
                    </td>
                  )
                })}
                <td className="px-4 py-2 text-center text-xs font-semibold text-ink font-mono">
                  {(() => {
                    const totals = learners.map(l => getRowTotal(l.id)).filter(v => v > 0)
                    return totals.length > 0
                      ? (totals.reduce((a, b) => a + b, 0) / totals.length).toFixed(1)
                      : '-'
                  })()}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-xs text-ink-muted">
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-green-100 border border-green-300" /> {t('saved')}</div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-amber-100 border border-amber-300" /> {t('saving')}</div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-red-100 border border-red-300" /> {t('error')}</div>
        <span className="ml-auto">{t('autosave')}</span>
      </div>
    </div>
  )
}
