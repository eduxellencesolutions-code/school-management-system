'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { generateReport } from '@/app/(dashboard)/reports/actions'
import { FileText, Loader2 } from 'lucide-react'

interface Props {
  groupId: string
  groupName: string
  type: 'broadsheet' | 'result_cards'
  label?: string
}

export default function GenerateReportButton({ groupId, groupName, type, label }: Props) {
  const [pending, startTransition] = useTransition()
  const [notice, setNotice] = useState<{ message: string; payUrl?: string } | null>(null)
  const router = useRouter()

  function handleClick() {
    if (!confirm(`Generate ${type === 'broadsheet' ? 'broadsheet' : 'result cards'} for "${groupName}"?`)) return
    setNotice(null)
    const fd = new FormData()
    fd.append('group_id', groupId)
    fd.append('type', type)
    startTransition(async () => {
      const result = await generateReport(fd)
      if (result && !result.success) {
        const failure = result as { message?: string; payUrl?: string }
        setNotice({ message: failure.message || 'Could not generate this report.', payUrl: failure.payUrl })
        return
      }
      router.refresh()
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="btn-primary btn-sm btn disabled:opacity-50"
      >
        {pending
          ? <><Loader2 size={13} className="animate-spin" /> Generating…</>
          : <><FileText size={13} /> {label ?? 'Generate report'}</>
        }
      </button>
      {notice && (
        <p className="mt-1 text-xs text-red-600">
          {notice.message}{' '}
          {notice.payUrl && (
            <Link href={notice.payUrl} className="font-medium underline">Pay now</Link>
          )}
        </p>
      )}
    </>
  )
}