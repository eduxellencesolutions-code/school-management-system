'use client'

import { useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import * as XLSX from 'xlsx'
import JSZip from 'jszip'
import { pdf } from '@react-pdf/renderer'
import { saveAs } from 'file-saver'
import { Download, FileSpreadsheet, FileDown, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { StudentReportCard } from './StudentReportCard'
import { getReportLabels } from '@/lib/pdf/reportLabels'
import { useTranslations as useTx } from 'next-intl'

interface School { name: string; motto?: string; logo_url?: string; address?: string }

interface ReportCardSettings {
  showAttendance: boolean
  showTeacherRemark: boolean
  showSignatoryRemark: boolean
  showSignatorySignature: boolean
  showSchoolSeal: boolean
}

interface Props {
  reportId: string
  groupName: string
  termName: string
  sessionName: string
  learners: any[]
  subjects: any[]
  school: School
  teacherName?: string
  teacherSignature?: string
  principalName?: string
  principalTitle?: string
  principalSignature?: string
  studentRemarks: Record<string, { teacher_remark?: string; principal_remark?: string }>
  generatedDate?: string
  canDownloadPdf: boolean
  isSolo: boolean
  reportCardSettings?: ReportCardSettings
  subjectComponentsMap: Record<string, string[]>
  /** The school's report_language. Solo teachers have none, so the viewer's language is used. */
  reportLanguage?: string | null
}

const q = (v: unknown) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export default function ReportDownloadButtons({
  reportId, groupName, termName, sessionName, learners, subjects,
  school, teacherName, teacherSignature, principalName, principalTitle, principalSignature,
  studentRemarks, generatedDate, canDownloadPdf, isSolo, reportCardSettings,
  subjectComponentsMap, reportLanguage,
}: Props) {
  const tx = useTx('auto.componentsReportsReportDownloadButtons')
  const t = useTranslations('reportDl')
  const viewerLocale = useLocale()
  const L = getReportLabels(reportLanguage ?? viewerLocale)
  const [generatingPdf, setGeneratingPdf] = useState(false)

  function buildHeaders() {
    return [L.colNo, L.colStudent, L.colAdm,
      ...subjects.flatMap((s: any) => [
        ...(subjectComponentsMap[s.id] ?? []).map((name: string) => `${s.name} (${name})`),
        `${s.name} (${L.subjectTotal})`,
      ]),
      L.colTotal, L.colAverage, L.colGrade, L.colPos]
  }

  function buildRows() {
    return learners.map((r: any, i: number) => [
      i + 1, `${r.last_name} ${r.first_name}`, r.admission_number ?? '',
      ...subjects.flatMap((s: any) => {
        const detail = r.subject_details?.find((d: any) => d.subject_id === s.id)
        const comps = detail?.component_scores ?? []
        return [...comps.map((c: any) => c.score ?? ''), detail?.total ?? r.subject_totals?.[s.id] ?? '']
      }),
      r.overall_total, r.average, r.grade, r.position,
    ])
  }

  function downloadCSV() {
    const csv = [buildHeaders(), ...buildRows()].map(row => row.map(q).join(',')).join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${groupName}_${termName}_${L.fileBroadsheet}.csv`; a.click()
    URL.revokeObjectURL(url)
    toast.success(t('csvOk'))
  }

  function downloadExcel() {
    const wb = XLSX.utils.book_new()
    const headerRow = buildHeaders()
    const titleRows: unknown[][] = [[L.broadsheetTitle(groupName, termName)], [], headerRow]
    const ws = XLSX.utils.aoa_to_sheet([...titleRows, ...buildRows()])
    const totalColumns = headerRow.length
    ws['!cols'] = [
      { wch: 4 }, { wch: 24 }, { wch: 12 },
      ...Array(Math.max(0, totalColumns - 7)).fill({ wch: 10 }),
      { wch: 8 }, { wch: 8 }, { wch: 9 }, { wch: 6 },
    ]
    XLSX.utils.book_append_sheet(wb, ws, L.sheetName)
    XLSX.writeFile(wb, `${groupName}_${termName}_${L.fileBroadsheet}.xlsx`)
    toast.success(t('excelOk'))
  }

  async function downloadPDF() {
    if (!canDownloadPdf) { toast.error(t('pdfNoPlan')); return }
    if (learners.length === 0) { toast.error(t('noStudents')); return }

    setGeneratingPdf(true)
    const loadingToast = toast.loading(t('generatingAll', { count: learners.length }))

    try {
      const pdfBlobs: { name: string; blob: Blob }[] = []
      const classAverage = learners.length > 0
        ? learners.reduce((sum: number, l: any) => sum + (l.average ?? 0), 0) / learners.length
        : undefined

      for (let i = 0; i < learners.length; i++) {
        const row = learners[i]
        toast.loading(t('generatingOne', { i: i + 1, n: learners.length }), { id: loadingToast })

        const subjectResults = subjects.map((s: any) => {
          const detail = row.subject_details?.find((d: any) => d.subject_id === s.id)
          const components = (detail?.component_scores ?? []).map((c: any) => ({
            name: c.name, score: c.score, max_score: c.max_score,
          }))
          return {
            subject_id: s.id, subject_name: s.name, components,
            total: detail?.total ?? row.subject_totals?.[s.id] ?? 0,
            max_score: detail?.max_score ?? 100,
            percentage: detail?.percentage ?? 0,
            grade: detail?.grade ?? '-',
          }
        })

        const remarks = studentRemarks[row.learner_id] ?? {}

        const pdfDoc = (
          <StudentReportCard
            student={{ first_name: row.first_name, last_name: row.last_name, admission_number: row.admission_number }}
            school={school}
            results={{
              subjects: subjectResults,
              grand_total: row.overall_total,
              max_possible: subjectResults.reduce((sum, s) => sum + s.max_score, 0),
              average: row.average, percentage: row.percentage, grade: row.grade, position: row.position,
              class_size: learners.length, class_average: classAverage,
            }}
            className={groupName}
            termName={termName}
            sessionName={sessionName}
            studentRemarks={remarks}
            teacherName={teacherName}
            teacherSignature={teacherSignature}
            principalName={principalName}
            principalTitle={principalTitle}
            principalSignature={principalSignature}
            reportId={reportId}
            generatedDate={generatedDate}
            showAttendance={reportCardSettings?.showAttendance ?? false}
            showTeacherRemark={reportCardSettings?.showTeacherRemark ?? true}
            showSignatoryRemark={reportCardSettings?.showSignatoryRemark ?? true}
            showSignatorySignature={reportCardSettings?.showSignatorySignature ?? true}
            showSchoolSeal={reportCardSettings?.showSchoolSeal ?? true}
            isSolo={isSolo}
            labels={L}
          />
        )

        const blob = await pdf(pdfDoc).toBlob()
        pdfBlobs.push({ name: `${row.last_name}_${row.first_name}_${L.fileCard}.pdf`, blob })
      }

      toast.dismiss(loadingToast)

      if (pdfBlobs.length === 1) {
        saveAs(pdfBlobs[0].blob, pdfBlobs[0].name)
      } else {
        const zip = new JSZip()
        pdfBlobs.forEach(({ name, blob }) => zip.file(name, blob))
        const zipBlob = await zip.generateAsync({ type: 'blob' })
        saveAs(zipBlob, `${groupName}_${termName}_${L.fileCards}.zip`)
      }
      toast.success(t('downloaded', { count: pdfBlobs.length }))
    } catch (error) {
      console.error('PDF generation error:', error)
      toast.dismiss(loadingToast)
      toast.error(t('failed', { message: error instanceof Error ? error.message : t('unknown') }))
    } finally {
      setGeneratingPdf(false)
    }
  }

  return (
    <div className="flex gap-2 flex-wrap">
      <button onClick={downloadCSV} className="btn-secondary btn-sm btn flex items-center gap-1.5">
        <Download size={13} /> CSV
      </button>
      <button onClick={downloadExcel} className="btn-secondary btn-sm btn flex items-center gap-1.5">
        <FileSpreadsheet size={13} /> {tx('excel')}
      </button>
      {canDownloadPdf && (
        <button onClick={downloadPDF} disabled={generatingPdf} className="btn-primary btn-sm btn flex items-center gap-1.5 disabled:opacity-50">
          {generatingPdf ? <><Loader2 size={13} className="animate-spin" /> {t('generating')}</> : <><FileDown size={13} /> {t('pdfBtn')}</>}
        </button>
      )}
    </div>
  )
}
