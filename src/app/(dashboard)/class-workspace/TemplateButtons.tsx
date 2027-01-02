'use client'

import { useState } from 'react'
import * as XLSX from 'xlsx'
import { FORMAT_ID, FORMAT_VERSION, buildWorkbook, buildCsv, fileBaseName, type SubjectFileMeta, type SubjectFileRow } from '@/lib/classTeacher/subjectFile'
import { getTemplateData } from './actions'
import { useTranslations as useTx } from 'next-intl'

export default function TemplateButtons({ groupId, termId, ctSubjectId }: { groupId: string; termId: string; ctSubjectId: string }) {
  const tx = useTx('auto.dashboardClassWorkspaceTemplateButtons')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function download(kind: 'xlsx' | 'csv') {
    setBusy(true); setErr('')
    const res = await getTemplateData(groupId, termId, ctSubjectId)
    setBusy(false)
    if (!res.ok) { setErr(res.error); return }
    const meta = { format: FORMAT_ID, version: FORMAT_VERSION, ...res.meta, grading_fingerprint: '', exported_by: '', exported_at: new Date().toISOString(), checksum: '' } as unknown as SubjectFileMeta
    const rows = res.rows.map(r => ({ ...r, components: {}, total: null, percentage: null, grade: '', position: null, remark: '', status: 'present' })) as unknown as SubjectFileRow[]
    const name = `${fileBaseName(meta)}_template`
    if (kind === 'xlsx') {
      const wb = buildWorkbook(meta, rows)
      const max = res.meta.components.map(c => `${c.name} (0 to ${c.max})`).join(', ')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['How to fill this file'],
        [`Subject: ${res.meta.subject_name}. Class: ${res.meta.class}. ${res.meta.session} ${res.meta.term}.`],
        [`Type each student's scores in the columns: ${max}.`],
        ['Leave Total, Percentage, Grade, Position, Remark and Status as they are. They are worked out when the file is imported.'],
        ['Do not change the Admission No column, the column headings or the Meta sheet.'],
        ['Send the file back to the class teacher, who uploads it in the Class Teacher Workspace.'],
      ]), 'Read me')
      XLSX.writeFile(wb, `${name}.xlsx`)
    } else {
      const blob = new Blob([buildCsv(meta, rows)], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `${name}.csv`; a.click()
      URL.revokeObjectURL(url)
    }
  }

  return (
    <div className="mb-1 flex flex-col items-end gap-0.5">
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => download('xlsx')} className="text-xs text-brand-600 hover:underline">{busy ? tx('preparing') : tx('templateExcel')}</button>
        <button type="button" disabled={busy} onClick={() => download('csv')} className="text-xs text-brand-600 hover:underline">CSV</button>
      </div>
      {err && <span className="max-w-[16rem] text-right text-[11px] text-red-600">{err}</span>}
    </div>
  )
}