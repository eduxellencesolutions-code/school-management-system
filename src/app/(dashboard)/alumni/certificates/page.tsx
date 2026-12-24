import Link from 'next/link'
import DocumentCentre from '@/components/alumni/DocumentCentre'

export const dynamic = 'force-dynamic'

export default function CertificatesPage() {
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Certificates</h1>
          <p className="page-subtitle">Generate numbered certificates for graduates. Each one carries a QR code anyone can scan to check it, and a corrected or revoked certificate is shown as such. Documents already issued never change when you edit wording or designs.</p>
        </div>
        <div className="flex gap-2"><Link href="/alumni/certificates/bulk" className="btn-secondary btn-sm btn">Bulk generate</Link><Link href="/alumni/templates/transcripts" className="btn-secondary btn-sm btn">Transcript templates</Link><Link href="/alumni/templates" className="btn-secondary btn-sm btn">Templates</Link><Link href="/alumni/certificates/signatories" className="btn-secondary btn-sm btn">Signatures and seal</Link></div>
      </div>
      <DocumentCentre />
    </div>
  )
}
