import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import TranscriptCentre from '@/components/alumni/TranscriptCentre'

export const dynamic = 'force-dynamic'

export default async function TranscriptsPage() {
  const t = await getTranslations('transcriptsPage')
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{t('title')}</h1>
          <p className="page-subtitle">{t('subtitle')}</p>
        </div>
        <Link href="/alumni/certificates/signatories" className="btn-secondary btn-sm btn">{t('signaturesSeal')}</Link>
      </div>
      <TranscriptCentre />
    </div>
  )
}