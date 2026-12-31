'use client'

import { useState } from 'react'
import { useTranslations as useTx } from 'next-intl'

export default function EnquiryForm({ profileId, color }: { profileId?: string; color?: string }) {
  const tx = useTx('auto.componentsSiteEnquiryForm')
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '', website: '' })
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)
  const input = 'w-full rounded-md border border-slate-300 px-3 py-2 text-sm'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setState('sending')
    try {
      const res = await fetch('/api/our-team/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, profileId }) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) { setError(d.error ?? tx('yourMessageCouldNotBe')); setState('idle'); return }
      setState('done')
    } catch {
      setError(tx('yourMessageCouldNotBe2'))
      setState('idle')
    }
  }

  if (state === 'done') return <p className="rounded-md bg-green-50 px-4 py-3 text-sm text-green-800">{tx('thankYouYourMessageHas')}</p>
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-sm text-slate-700">{tx('yourName')}<input className={input} required minLength={2} maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="flex flex-col gap-1 text-sm text-slate-700">{tx('yourEmail')}<input className={input} type="email" maxLength={120} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label className="flex flex-col gap-1 text-sm text-slate-700 sm:col-span-2">{tx('orYourPhoneNumber')}<input className={input} inputMode="tel" maxLength={20} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
      <label className="flex flex-col gap-1 text-sm text-slate-700 sm:col-span-2">{tx('message')}<textarea className={input} rows={4} required minLength={5} maxLength={1500} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}><label>{tx('website')}<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label></div>
      <p className="text-xs text-slate-500 sm:col-span-2">{tx('weUseYourDetailsOnly')}</p>
      {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2"><button type="submit" disabled={state === 'sending'} className="rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-60" style={{ background: color ?? '#1d4ed8' }}>{state === 'sending' ? tx('sending') : tx('sendToTheSchoolOffice')}</button></div>
    </form>
  )
}