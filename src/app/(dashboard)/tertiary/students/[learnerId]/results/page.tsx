import { getTranslations } from 'next-intl/server'
import ResultsExperience from '@/components/results/ResultsExperience'

export default async function StaffStudentResultsPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const t = await getTranslations('tres')
  const { learnerId } = await params
  return (
    <div>
      <p className="text-xs text-ink-muted mb-3">{t('note')}</p>
      <ResultsExperience learnerId={learnerId} />
    </div>
  )
}