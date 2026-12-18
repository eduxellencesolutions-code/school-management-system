'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'

export default function ToastHandler() {
  const t = useTranslations('toastH')
  const searchParams = useSearchParams()

  useEffect(() => {
    const success = searchParams.get('success')
    const error = searchParams.get('error')

    if (success === 'restored' || success === 'emptied') toast.success(t(success))
    if (error && ['unauthorized', 'not_found', 'failed', 'missing_id'].includes(error)) toast.error(t(error))
  }, [searchParams, t])

  return null
}