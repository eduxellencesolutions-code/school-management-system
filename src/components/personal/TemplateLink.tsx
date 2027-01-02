'use client'

const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

export default function TemplateLink({ fileName, headers, rows = [], label = 'Download template (CSV)' }: { fileName: string; headers: string[]; rows?: string[][]; label?: string }) {
  function download() {
    const lines = [headers, ...rows].map(r => r.map(esc).join(','))
    const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    URL.revokeObjectURL(url)
  }
  return <button type="button" onClick={download} className="text-xs text-brand-600 hover:underline">{label}</button>
}