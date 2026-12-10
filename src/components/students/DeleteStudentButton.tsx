'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Trash2 } from 'lucide-react'

interface Props {
  studentId: string
  studentName: string
}

export default function DeleteStudentButton({ studentId, studentName }: Props) {
  const t = useTranslations('comp')
  const [loading, setLoading] = useState(false)

  async function handleDelete() {
    if (!confirm(t('deleteStudentConfirm', { name: studentName }))) return

    setLoading(true)
    const formData = new FormData()
    formData.append('id', studentId)

    const { deleteStudent } = await import('@/app/(dashboard)/students/actions')
    await deleteStudent(formData)

    // The action redirects, so nothing after this runs.
  }

  return (
    <button
      onClick={handleDelete}
      disabled={loading}
      className="btn btn-sm text-red-600 hover:bg-red-50 border border-red-200"
    >
      <Trash2 size={12} /> {loading ? '...' : t('delete')}
    </button>
  )
}