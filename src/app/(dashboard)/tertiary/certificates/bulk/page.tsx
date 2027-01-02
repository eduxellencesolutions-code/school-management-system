import BulkCertificates from '@/components/alumni/BulkCertificates'
import { useTranslations as useTx } from 'next-intl'

export const dynamic = 'force-dynamic'

export default function BulkCertificatesPage() {
  const tx = useTx('auto.dashboardTertiaryCertificatesBulkPage')
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">{tx('bulkCertificates')}</h1>
        <p className="page-subtitle">{tx('searchByProgrammeReviewWho')}</p>
      </div>
      <BulkCertificates mode="tertiary" />
    </div>
  )
}
