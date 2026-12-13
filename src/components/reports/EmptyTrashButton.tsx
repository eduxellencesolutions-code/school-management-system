'use client'

import { Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { emptyTrash } from '@/app/(dashboard)/reports/actions'

export default function EmptyTrashButton() {
  const t = useTranslations('trashBtn')
  return (
    <form action={emptyTrash}>
      <button
        type="submit"
        className="btn-secondary btn-sm btn text-red-600 hover:bg-red-50 border-red-200"
        onClick={(e) => {
          if (!confirm(t('confirm'))) e.preventDefault()
        }}
      >
        <Trash2 size={14} /> {t('label')}
      </button>
    </form>
  )
}