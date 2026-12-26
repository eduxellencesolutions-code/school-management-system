import Link from 'next/link'
import SignatoryManager from '@/components/alumni/SignatoryManager'

export const dynamic = 'force-dynamic'

export default function SignatoriesPage() {
  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <Link href="/alumni/certificates" className="text-sm text-ink-muted hover:text-ink">Back to certificates</Link>
        <h1 className="page-title mt-1">Signatures and seal</h1>
        <p className="page-subtitle">Add the officers who sign your certificates and upload their signature images and your official seal. Images are stored privately and only used when a document is generated. Certificates already issued keep the signatures they were issued with.</p>
      </div>
      <SignatoryManager />
    </div>
  )
}
