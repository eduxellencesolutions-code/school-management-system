"use client"

import { useState } from 'react'
import { useTranslations as useTx } from 'next-intl'

export default function StaffActivatePage() {
  const tx = useTx('auto.staffActivatePage')
  const [staffNumber, setStaffNumber] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ signInEmail: string; generatedEmail: boolean; name: string } | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (password !== confirm) { setError(tx('theTwoPasswordsDoNot')); return }
    setBusy(true)
    try {
      const res = await fetch('/api/staff/activate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffNumber, code, password }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? tx('somethingWentWrong')); return }
      setDone(data)
    } finally { setBusy(false) }
  }

  if (done) {
    return (
      <main className="mx-auto max-w-md p-6" data-testid="activation-done">
        <h1 className="text-2xl font-semibold">{tx('welcome')} {done.name}</h1>
        <p className="mt-3">{tx('yourAccountIsReady')}</p>
        <p className="mt-3 text-sm">{tx('yourSignIn')} {done.generatedEmail ? tx('idUseItInThe') : 'email'} {tx('is')}</p>
        <p className="mt-1 break-all rounded bg-gray-100 p-3 font-mono" data-testid="sign-in-id">{done.signInEmail}</p>
        {done.generatedEmail && <p className="mt-2 text-sm text-amber-700">{tx('writeThisDownYouWill')}</p>}
        <a href="/login" className="mt-5 inline-block rounded bg-blue-600 px-4 py-2 text-white">{tx('goToSignIn')}</a>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-2xl font-semibold">{tx('activateYourStaffAccount')}</h1>
      <p className="mt-2 text-sm text-gray-600">{tx('enterTheDetailsFromYour')}</p>
      {error && <div role="alert" className="mt-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      <form onSubmit={submit} className="mt-4 space-y-3 text-sm">
        <label className="block">{tx('staffId')}
          <input data-testid="act-staff-id" required autoComplete="off" value={staffNumber} onChange={e => setStaffNumber(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block">{tx('invitationCode')}
          <input data-testid="act-code" required autoComplete="off" placeholder={tx('xxxxxXxxxx')} value={code} onChange={e => setCode(e.target.value)} className="mt-1 w-full rounded border px-3 py-2 font-mono uppercase" />
        </label>
        <label className="block">{tx('chooseAPassword8Characters')}
          <input data-testid="act-password" required type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block">{tx('repeatThePassword')}
          <input data-testid="act-confirm" required type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <button data-testid="act-submit" type="submit" disabled={busy} className="w-full rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
          {busy ? tx('activating') : tx('activateAccount')}
        </button>
      </form>
    </main>
  )
}
