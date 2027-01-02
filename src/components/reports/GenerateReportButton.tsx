'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { generateReport } from '@/app/(dashboard)/reports/actions'
import { FileText, Loader2 } from 'lucide-react'

interface Props {
  groupId: string
  groupName: string
  type: 'broadsheet' | 'result_card'
  label?: string
}

type Failure = {
  message?: string
  payUrl?: string
  quote?: { active_student_count?: number; local_currency?: string; local_amount?: number } | null
}

function describeFailure(f: Failure, t: (key: string, values?: Record<string, string | number>) => string): string {
  if (f.message) return f.message
  const q = f.quote
  if (q?.local_amount && q.local_currency) {
    return q.active_student_count
      ? t('payRequiredWithStudents', {
          currency: q.local_currency,
          amount: q.local_amount.toLocaleString(),
          count: q.active_student_count.toLocaleString(),
        })
      : t('payRequired')
  }
  return f.payUrl ? t('payRequired') : t('couldNotGenerate')
}

export default function GenerateReportButton({ groupId, groupName, type, label }: Props) {
  const t = useTranslations('genReportBtn')
  const [pending, startTransition] = useTransition()
  const [notice, setNotice] = useState<{ message: string; payUrl?: string } | null>(null)
  const router = useRouter()

  function handleClick() {
    const typeLabel = type === 'broadsheet' ? t('confirmBroadsheet') : t('confirmResultCards')
    if (!confirm(t('confirm', { type: typeLabel, name: groupName }))) return
    setNotice(null)
    const fd = new FormData()
    fd.append('group_id', groupId)
    fd.append('type', type)
    startTransition(async () => {
      const result = await generateReport(fd)
      if (result && !result.success) {
        const failure = result as Failure
        setNotice({ message: describeFailure(failure, t), payUrl: failure.payUrl })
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
        {pending ? (
          <>
            <Loader2 size={13} className="animate-spin" /> {t('generating')}
          </>
        ) : (
          <>
            <FileText size={13} /> {label ?? t('generateReport')}
          </>
        )}
      </button>
      {notice && (
        <p className="mt-1 text-xs text-red-600">
          {notice.message}{' '}
          {notice.payUrl && (
            <Link href={notice.payUrl} className="font-medium underline">{t('payNow')}</Link>
          )}
        </p>
      )}
    </>
  )
}