'use client'
import { useTranslations as useTx } from 'next-intl'
export default function PrintCertificateButton() {
  const tx = useTx('auto.componentsAlumniPrintCertificateButton')
  return <button onClick={() => window.print()} className="btn-primary btn-sm btn">{tx('printOrSaveAsPdf')}</button>
}
