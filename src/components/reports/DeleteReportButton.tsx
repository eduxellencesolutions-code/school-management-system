'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Trash2 } from 'lucide-react'
import { softDeleteReport } from '@/app/(dashboard)/reports/[id]/actions'
import toast from 'react-hot-toast'

interface Props {
  reportId: string
  reportName: string
  canDelete: boolean
  isPermanent?: boolean
}

export default function DeleteReportButton({ reportId, reportName, canDelete, isPermanent = false }: Props) {
  const t = useTranslations('comp')
  const te = useTranslations('reportErr')
  const [isDeleting, setIsDeleting] = useState(false)

  if (!canDelete) return null

  const handleDelete = async () => {
    const confirmMessage = isPermanent
      ? t('reportPermConfirm', { name: reportName })
      : t('reportTrashConfirm', { name: reportName })

    if (!confirm(confirmMessage)) return

    setIsDeleting(true)
    try {
      const formData = new FormData()
      formData.append('id', reportId)
      formData.append('permanent', isPermanent ? 'true' : 'false')

      const result = await softDeleteReport(formData)
      if (!result.success) {
        const code = (result as { code?: string }).code
        toast.error(code && te.has(code) ? te(code) : t('reportDeleteFailed'))
        return
      }

      toast.success(isPermanent ? t('reportDeletedPerm') : t('reportTrashed'))
      window.location.reload()
    } catch (error) {
      console.error('Delete error:', error)
      toast.error(t('reportDeleteError'))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <button
      onClick={handleDelete}
      disabled={isDeleting}
      className={`btn-sm btn border ${isPermanent ? 'border-red-300 text-red-700 hover:bg-red-50' : 'border-red-200 text-red-600 hover:bg-red-50'} transition-colors flex items-center gap-1 disabled:opacity-50`}
    >
      <Trash2 size={14} />
      {isDeleting ? t('deleting') : t('delete')}
    </button>
  )
}