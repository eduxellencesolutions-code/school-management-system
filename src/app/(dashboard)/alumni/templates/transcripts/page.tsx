import Link from 'next/link'
import TranscriptTemplateList from '@/components/alumni/TranscriptTemplateList'
import { useTranslations as useTx } from 'next-intl'

export const dynamic = 'force-dynamic'

export default function TranscriptTemplatesPage() {
  const tx = useTx('auto.dashboardAlumniTemplatesTranscriptsPage')
  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <h1 className="page-title">{tx('transcriptTemplates')}</h1>
        <p className="page-subtitle">{tx('putYourLetterheadBehindSchool')}</p>
      </div>
      <TranscriptTemplateList />
      <Link href="/alumni/templates" className="text-sm text-ink-muted hover:text-ink">{tx('certificateTemplates')}</Link>
    </div>
  )
}
