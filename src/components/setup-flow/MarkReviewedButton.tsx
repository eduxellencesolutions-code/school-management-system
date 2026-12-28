'use client'

import { useState } from 'react'

export default function MarkReviewedButton({ stepKey, label = 'I have reviewed the roles' }: { stepKey: 'roles' | 'addons' | 'wallet'; label?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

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

  if (state === 'done') return <p className="text-xs text-green-700">Marked as reviewed. Your setup guide has been updated.</p>
  return (
    <div className="flex items-center gap-2">
      <button type="button" disabled={state === 'busy'} onClick={go} className="rounded border border-surface-200 text-xs px-3 py-1.5 disabled:opacity-60">{label}</button>
      {state === 'error' && <span className="text-xs text-red-700">Could not save that. Try again.</span>}
    </div>
  )
}