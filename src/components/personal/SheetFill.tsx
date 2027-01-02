'use client'

import { useRef, useState } from 'react'
import { useTranslations as useTx } from 'next-intl'

export default function SheetFill({ targetName = 'text' }: { targetName?: string }) {
  const tx = useTx('auto.componentsPersonalSheetFill')
  const ref = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const lower = file.name.toLowerCase()
      let csv = ''
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const XLSX = await import('xlsx')
        const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' })
        csv = XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]], { blankrows: false })
      } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
        csv = await file.text()
      } else {
        setMsg(tx('chooseAnXlsxXlsOr'))
        return
      }
      const ta = ref.current?.closest('form')?.querySelector(`textarea[name="${targetName}"]`) as HTMLTextAreaElement | null
      if (!ta) { setMsg(tx('couldNotFindTheBox')); return }
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
      setter?.call(ta, csv)
      ta.dispatchEvent(new Event('input', { bubbles: true }))
      const lines = csv.split(/\r?\n/).filter(l => l.trim() !== '').length
      setMsg(`${Math.max(lines - 1, 0)} row(s) loaded from ${file.name}. Check them below before importing.`)
    } catch {
      setMsg(tx('thatFileCouldNotBe'))
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <input ref={ref} type="file" accept=".xlsx,.xls,.csv,.txt,text/csv" onChange={onChange} className="text-sm" />
      {msg && <p className="text-xs text-ink-muted">{msg}</p>}
    </div>
  )
}