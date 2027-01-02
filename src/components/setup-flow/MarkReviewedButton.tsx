'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'

export default function MarkReviewedButton({ stepKey, label }: { stepKey: 'roles' | 'addons' | 'wallet'; label?: string }) {
  const t = useTranslations('markReviewed')
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const displayLabel = label ?? t('defaultLabel')

  async function go() {
    setState('busy')
    try {
      const res = await fetch('/api/setup-flow', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', stepKey }),
      })
      if (!res.ok) throw new Error('failed')
      setState('done')
      window.dispatchEvent(new Event('setupflow:save'))
    } catch { setState('error') }
  }

  if (state === 'done') return <p className="text-xs text-green-700">{t('done')}</p>
  return (
    <div className="flex items-center gap-2">
      <button type="button" disabled={state === 'busy'} onClick={go} className="rounded border border-surface-200 text-xs px-3 py-1.5 disabled:opacity-60">{displayLabel}</button>
      {state === 'error' && <span className="text-xs text-red-700">{t('error')}</span>}
    </div>
  )
}