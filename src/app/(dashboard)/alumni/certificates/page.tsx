import Link from 'next/link'
import DocumentCentre from '@/components/alumni/DocumentCentre'
import { useTranslations as useTx } from 'next-intl'

export const dynamic = 'force-dynamic'

export default function CertificatesPage() {
  const tx = useTx('auto.dashboardAlumniCertificatesPage')
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{tx('certificates')}</h1>
          <p className="page-subtitle">{tx('generateNumberedCertificatesForGraduates')}</p>
        </div>
        <div className="flex gap-2"><Link href="/alumni/certificates/bulk" className="btn-secondary btn-sm btn">{tx('bulkGenerate')}</Link><Link href="/alumni/templates/transcripts" className="btn-secondary btn-sm btn">{tx('transcriptTemplates')}</Link><Link href="/alumni/templates" className="btn-secondary btn-sm btn">{tx('templates')}</Link><Link href="/alumni/certificates/signatories" className="btn-secondary btn-sm btn">{tx('signaturesAndSeal')}</Link></div>
      </div>
      <DocumentCentre />
    </div>
  )
}
