'use client'

export default function PrintButton({ label = 'Print or save as PDF' }: { label?: string }) {
  return <button type="button" onClick={() => window.print()} className="btn-secondary btn-sm btn print:hidden">{label}</button>
}