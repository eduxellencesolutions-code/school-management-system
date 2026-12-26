'use client'
export default function PrintCertificateButton() {
  return <button onClick={() => window.print()} className="btn-primary btn-sm btn">Print or save as PDF</button>
}
