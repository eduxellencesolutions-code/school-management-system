import TemplateEditor from '@/components/alumni/TemplateEditor'

export const dynamic = 'force-dynamic'

export default async function TemplateEditorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const raw = sp.id
  const id = (Array.isArray(raw) ? raw[0] : raw) || null
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <h1 className="page-title">{id ? 'Edit certificate template' : 'New certificate template'}</h1>
      <TemplateEditor key={id ?? 'new'} templateId={id} />
    </div>
  )
}
