import TemplateEditor from '@/components/alumni/TemplateEditor'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function TemplateEditorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.dashboardAlumniTemplatesEditorPage')
  const sp = await searchParams
  const raw = sp.id
  const id = (Array.isArray(raw) ? raw[0] : raw) || null
  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <h1 className="page-title">{id ? tx('editCertificateTemplate') : tx('newCertificateTemplate')}</h1>
      <TemplateEditor key={id ?? 'new'} templateId={id} />
    </div>
  )
}
