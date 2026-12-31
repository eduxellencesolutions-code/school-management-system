import TranscriptTemplateEditor from '@/components/alumni/TranscriptTemplateEditor'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function TranscriptTemplateEditorPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const tx = await getTx('auto.dashboardAlumniTemplatesTranscriptsEditorPage')
  const sp = await searchParams
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <h1 className="page-title">{tx('transcriptTemplate')}</h1>
      <TranscriptTemplateEditor templateId={sp.id ?? null} />
    </div>
  )
}
