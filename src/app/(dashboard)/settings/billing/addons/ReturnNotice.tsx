'use client'

import { useSearchParams } from 'next/navigation'
import { useTranslations as useTx } from 'next-intl'

export default function ReturnNotice() {
  const tx = useTx('auto.dashboardSettingsBillingAddonsReturnNotice')
  const params = useSearchParams()
  const back = params.get('invoice') || params.get('reference') || params.get('tx_ref') || params.get('checkout_id')
  if (!back) return null
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
      <p className="text-sm text-blue-800">
        {tx('thankYouWeAreConfirming')}
      </p>
    </div>
  )
}
