import TranscriptTemplateEditor from '@/components/alumni/TranscriptTemplateEditor'

export const dynamic = 'force-dynamic'

export default async function TranscriptTemplateEditorPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <h1 className="page-title">Transcript template</h1>
      <TranscriptTemplateEditor templateId={sp.id ?? null} />
    </div>
  )
}
