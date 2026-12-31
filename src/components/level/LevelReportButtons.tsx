'use client'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { REPORT_LABEL, downloadReportPdf, downloadReportXlsx, type LevelSheet, type ReportKind } from '@/lib/level/levelSheetFiles'

export default function LevelReportButtons({ sheet, beforeExport }: { sheet: LevelSheet; beforeExport?: () => Promise<boolean> }) {
  const t = useTranslations('levelReport')
  const [kind, setKind] = useState<ReportKind>('missing')
  const [busy, setBusy] = useState(false)
  async function go(ext: 'xlsx' | 'pdf') {
    setBusy(true)
    try {
      if (beforeExport && !(await beforeExport())) return
      if (ext === 'xlsx') await downloadReportXlsx(sheet, kind)
      else await downloadReportPdf(sheet, kind)
    } catch {
      toast.error(t('err'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <select className="input input-sm" value={kind} onChange={e => setKind(e.target.value as ReportKind)}>
        {(Object.keys(REPORT_LABEL) as ReportKind[]).map(k => <option key={k} value={k}>{REPORT_LABEL[k]}</option>)}
      </select>
      <button disabled={busy} className="btn-secondary btn-sm btn" onClick={() => void go('xlsx')}>{t('excel')}</button>
      <button disabled={busy} className="btn-secondary btn-sm btn" onClick={() => void go('pdf')}>{t('pdf')}</button>
    </span>
  )
}