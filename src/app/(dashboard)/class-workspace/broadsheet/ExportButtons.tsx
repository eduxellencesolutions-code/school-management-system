'use client'

import * as XLSX from 'xlsx'
import { useTranslations as useTx } from 'next-intl'

export interface SheetData {
  fileName: string
  title: string
  lines: string[][]
  groupHeader?: (string | number)[]
  groupSpans?: { start: number; len: number }[]
  header: (string | number)[]
  rows: (string | number)[][]
  footer: (string | number)[][]
  summary: [string, string | number][]
}

export default function ExportButtons({ data }: { data: SheetData }) {
  const tx = useTx('auto.dashboardClassWorkspaceBroadsheetExportButtons')
  function excel() {
    const aoa: (string | number)[][] = [[data.title], ...data.lines, [], ...(data.groupHeader ? [data.groupHeader] : []), data.header, ...data.rows, [], ...data.footer, [], ...data.summary.map(([k, v]) => [k, v])]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = data.header.map((_, i) => ({ wch: i === 2 ? 28 : i === 1 ? 16 : 9 }))
    if (data.groupHeader && data.groupSpans) {
      const r = 1 + data.lines.length + 1
      ws['!merges'] = data.groupSpans.filter(g => g.len > 1).map(g => ({ s: { r, c: g.start }, e: { r, c: g.start + g.len - 1 } }))
    }
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, tx('broadsheetSheet'))
    XLSX.writeFile(wb, `${data.fileName}.xlsx`)
  }
  return <button onClick={excel} className="btn-secondary btn-sm btn">{tx('exportExcel')}</button>
}