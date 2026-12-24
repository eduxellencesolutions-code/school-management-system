import Link from 'next/link'
import TranscriptCentre from '@/components/alumni/TranscriptCentre'

export const dynamic = 'force-dynamic'

export default function TranscriptsPage() {
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Transcripts</h1>
          <p className="page-subtitle">Transcripts are built from your published term reports, so they always match the report cards already issued. An official transcript needs every term on the student&apos;s record to be published. Anything else can be issued as a provisional or student copy, clearly marked on every page.</p>
        </div>
        <Link href="/alumni/certificates/signatories" className="btn-secondary btn-sm btn">Signatures and seal</Link>
      </div>
      <TranscriptCentre />
    </div>
  )
}
