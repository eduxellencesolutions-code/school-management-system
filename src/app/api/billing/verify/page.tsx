import { Suspense } from 'react'
import { getTranslations } from 'next-intl/server'
import VerifyContent from './VerifyContent'

export const dynamic = 'force-dynamic'

export default async function VerifyPage() {
  const t = await getTranslations('billingVerify')

  return (
    <Suspense fallback={
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="animate-pulse text-ink-muted">{t('loading')}</div>
      </div>
    }>
      <VerifyContent />
    </Suspense>
  )
}