import BulkCertificates from '@/components/alumni/BulkCertificates'

export const dynamic = 'force-dynamic'

export default function BulkCertificatesPage() {
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">Bulk certificates</h1>
        <p className="page-subtitle">Search by programme, review who is eligible and who is blocked, , and issue certificates for everyone at once. You get a ZIP of the PDFs, and each one is also stored in the student&apos;s document history.</p>
      </div>
      <BulkCertificates mode="tertiary" />
    </div>
  )
}
