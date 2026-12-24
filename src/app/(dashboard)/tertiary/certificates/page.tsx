import Link from 'next/link'
import TertiaryCertificateCentre from '@/components/alumni/TertiaryCertificateCentre'

export const dynamic = 'force-dynamic'

export default function TertiaryCertificatesPage() {
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Certificates</h1>
          <p className="page-subtitle">Certificates are issued only to students whose graduation has been approved. The programme, faculty, department, graduation session and classification come from the approved record, and each certificate carries a QR code that confirms it is valid or shows that it was revoked or replaced.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/tertiary/certificates/bulk" className="btn-secondary btn-sm btn">Bulk generate</Link>
          <Link href="/tertiary/transcripts" className="btn-secondary btn-sm btn">Transcripts</Link>
          <Link href="/alumni/certificates/signatories" className="btn-secondary btn-sm btn">Signatures and seal</Link>
        </div>
      </div>
      <TertiaryCertificateCentre />
    </div>
  )
}
