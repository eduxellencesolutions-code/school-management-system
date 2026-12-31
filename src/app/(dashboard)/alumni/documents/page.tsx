import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import LearnerDocuments from '@/components/alumni/LearnerDocuments'

export const dynamic = 'force-dynamic'

export default async function StudentDocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getTranslations('alumniDocuments')
  const sp = await searchParams
  const raw = sp.learner
  const learner = (Array.isArray(raw) ? raw[0] : raw) ?? ''
  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <Link href="/alumni/certificates" className="text-sm text-ink-muted hover:text-ink">{t('back')}</Link>
        <h1 className="page-title mt-1">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>
      {learner ? <LearnerDocuments learnerId={learner} /> : <p className="text-sm text-ink-muted">{t('pickFromList')}</p>}
    </div>
  )
}