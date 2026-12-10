'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { approveReport } from '@/app/(dashboard)/reports/[id]/actions'
import toast from 'react-hot-toast'

interface Props {
  reportId: string
}

export default function ApproveButton({ reportId }: Props) {
  const t = useTranslations('comp')
  const te = useTranslations('reportErr')
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)

  async function handleApprove() {
    if (isLoading) return

    setIsLoading(true)
    const formData = new FormData()
    formData.append('id', reportId)

    try {
      const result = await approveReport(formData)

      if (result.success) {
        toast.success(t('approved'))
        router.refresh()
      } else {
        const code = (result as { code?: string }).code
        toast.error(code && te.has(code) ? te(code) : t('approveFailed'))
      }
    } catch (err) {
      console.error('Approve error:', err)
      toast.error(t('approveError'))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <button
      onClick={handleApprove}
      disabled={isLoading}
      className="btn-success btn-sm btn flex items-center gap-1 disabled:opacity-50"
    >
      {isLoading ? (
        <Loader2 size={14} className="animate-spin" />
      ) : (
        <CheckCircle2 size={14} />
      )}
      {isLoading ? t('approving') : t('approve')}
    </button>
  )
}