'use client'

import { useSearchParams } from 'next/navigation'

export default function ReturnNotice() {
  const params = useSearchParams()
  const back = params.get('invoice') || params.get('reference') || params.get('tx_ref') || params.get('checkout_id')
  if (!back) return null
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
      <p className="text-sm text-blue-800">
        Thank you. We are confirming your payment. Your add-on updates as soon as it is confirmed, usually within a minute. Refresh this page to see it.
      </p>
    </div>
  )
}
