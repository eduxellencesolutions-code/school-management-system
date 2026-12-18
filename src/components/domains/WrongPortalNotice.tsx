// src/components/domains/WrongPortalNotice.tsx
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

export default async function WrongPortalNotice({
  orgId,
  orgName,
  correctPortalHref,
}: {
  orgId: string | null
  orgName: string | null
  correctPortalHref: string
}) {
  const t = await getTranslations('wrongPortal')
  const body = orgName
    ? t('bodyWithOrg', { orgName })
    : t('bodyGeneric')

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-4">
      <div className="card p-8 w-full max-w-md text-center">
        <h1 className="text-lg font-bold text-ink mb-2">{t('title')}</h1>
        <p className="text-sm text-ink-muted mb-6">{body}</p>
        <div className="flex flex-col gap-2">
          <Link href={correctPortalHref} className="btn-primary btn">
            {t('goToPortal')}
          </Link>
          <Link href="/login" className="btn-secondary btn text-sm">
            {t('signInDifferent')}
          </Link>
        </div>
      </div>
    </div>
  )
}