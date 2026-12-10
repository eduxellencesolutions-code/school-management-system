'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Trash2 } from 'lucide-react'

interface Props {
  groupId: string
  groupName: string
}

export default function DeleteGroupButton({ groupId, groupName }: Props) {
  const t = useTranslations('comp')
  const [loading, setLoading] = useState(false)

  async function handleDelete() {
    if (!confirm(t('deleteClassConfirm', { name: groupName }))) return

    setLoading(true)
    const formData = new FormData()
    formData.append('id', groupId)

    const { deleteGroup } = await import('@/app/(dashboard)/classes/actions')
    await deleteGroup(formData)

    // deleteGroup redirects, so nothing after this runs.
    // The classes page shows success/error via URL params.
  }

  return (
    <button
      onClick={handleDelete}
      disabled={loading}
      className="btn btn-sm text-red-600 hover:bg-red-50 border border-red-200 flex-1 justify-center"
    >
      <Trash2 size={12} /> {loading ? '...' : t('delete')}
    </button>
  )
}