// src/components/dashboard/Founding500Banner.tsx
'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations as useTx } from 'next-intl'

export default function Founding500Banner() {
  const tx = useTx('auto.componentsDashboardFounding500Banner')
  const [status, setStatus] = useState<any>(null)
  useEffect(() => {
    fetch('/api/founding-500/status').then(r => r.json()).then(setStatus).catch(() => {})
  }, [])
  if (!status?.eligible) return null
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-center justify-between">
      <div>
        <p className="font-semibold text-amber-900">{tx('youReEligibleForFounding')}</p>
        <p className="text-sm text-amber-700">{tx('activateYourFirstTermFounding')}</p>
      </div>
      <Link href="/founding-500/enroll" className="bg-amber-600 text-white text-sm font-semibold px-4 py-2 rounded-lg whitespace-nowrap">
        {tx('activateFounding500')}
      </Link>
    </div>
  )
}