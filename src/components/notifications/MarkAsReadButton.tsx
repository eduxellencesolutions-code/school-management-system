'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import { markAllNotificationsAsRead } from '@/app/(dashboard)/notifications/actions'
import toast from 'react-hot-toast'

export default function MarkAsReadButton() {
  const t = useTranslations('bell')
  const router = useRouter()

  async function handleMarkAllAsRead() {
    const result = await markAllNotificationsAsRead()
    if (result.success) {
      toast.success(t('allMarked'))
      router.refresh()
    } else {
      toast.error(t('markAllFail'))
    }
  }

  return (
    <button
      onClick={handleMarkAllAsRead}
      className="btn-secondary btn-sm btn flex items-center gap-1"
    >
      <Check size={14} /> {t('markAllRead')}
    </button>
  )
}