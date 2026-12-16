import { getTranslations } from 'next-intl/server'
import { ShieldOff } from 'lucide-react'

export default async function AccessDeniedPage() {
  const t = await getTranslations('accessDenied')

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-4">
      <div className="card p-8 max-w-md text-center flex flex-col items-center gap-3">
        <ShieldOff size={40} className="text-ink-faint" />
        <h1 className="text-lg font-semibold text-ink">{t('title')}</h1>
        <p className="text-sm text-ink-muted">{t('body')}</p>
        <a href="https://results.eduxellence.org/workspaces" className="btn-primary btn mt-2">
          {t('returnToWorkspace')}
        </a>
      </div>
    </div>
  )
}