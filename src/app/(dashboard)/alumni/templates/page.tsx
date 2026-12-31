import TemplateList from '@/components/alumni/TemplateList'
import { useTranslations as useTx } from 'next-intl'

export const dynamic = 'force-dynamic'

export default function TemplatesPage() {
  const tx = useTx('auto.dashboardAlumniTemplatesPage')
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">{tx('certificateTemplates')}</h1>
        <p className="page-subtitle">{tx('uploadYourInstitutionSOwn')}</p>
      </div>
      <TemplateList />
    </div>
  )
}
