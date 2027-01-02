import Link from 'next/link'
import SignatoryManager from '@/components/alumni/SignatoryManager'
import { useTranslations as useTx } from 'next-intl'

export const dynamic = 'force-dynamic'

export default function SignatoriesPage() {
  const tx = useTx('auto.dashboardAlumniCertificatesSignatoriesPage')
  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <Link href="/alumni/certificates" className="text-sm text-ink-muted hover:text-ink">{tx('backToCertificates')}</Link>
        <h1 className="page-title mt-1">{tx('signaturesAndSeal')}</h1>
        <p className="page-subtitle">{tx('addTheOfficersWhoSign')}</p>
      </div>
      <SignatoryManager />
    </div>
  )
}
