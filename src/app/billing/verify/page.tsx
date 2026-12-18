import { Suspense } from 'react'
import { getTranslations } from 'next-intl/server'
import VerifyClient from './VerifyClient'

export const dynamic = 'force-dynamic'

export default async function BillingVerifyPage() {
  const t = await getTranslations('billingVerify')

  return (
    <Suspense fallback={<div>{t('loading')}</div>}>
      <VerifyClient />
    </Suspense>
  )
}