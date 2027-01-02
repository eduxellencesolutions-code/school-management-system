import Link from 'next/link'
import TertiaryCertificateCentre from '@/components/alumni/TertiaryCertificateCentre'
import { useTranslations as useTx } from 'next-intl'

export const dynamic = 'force-dynamic'

export default function TertiaryCertificatesPage() {
  const tx = useTx('auto.dashboardTertiaryCertificatesPage')
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{tx('certificates')}</h1>
          <p className="page-subtitle">{tx('certificatesAreIssuedOnlyTo')}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/tertiary/certificates/bulk" className="btn-secondary btn-sm btn">{tx('bulkGenerate')}</Link>
          <Link href="/tertiary/transcripts" className="btn-secondary btn-sm btn">{tx('transcripts')}</Link>
          <Link href="/alumni/certificates/signatories" className="btn-secondary btn-sm btn">{tx('signaturesAndSeal')}</Link>
        </div>
      </div>
      <TertiaryCertificateCentre />
    </div>
  )
}
