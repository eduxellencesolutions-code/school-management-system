"use client"

import { useState } from 'react'

export default function StaffActivatePage() {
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
    if (password !== confirm) { setError('The two passwords do not match.'); return }
    setBusy(true)
    try {
      const res = await fetch('/api/staff/activate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffNumber, code, password }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Something went wrong.'); return }
      setDone(data)
    } finally { setBusy(false) }
  }

  if (done) {
    return (
      <main className="mx-auto max-w-md p-6" data-testid="activation-done">
        <h1 className="text-2xl font-semibold">Welcome, {done.name}</h1>
        <p className="mt-3">Your account is ready.</p>
        <p className="mt-3 text-sm">Your sign-in {done.generatedEmail ? 'ID (use it in the email box)' : 'email'} is:</p>
        <p className="mt-1 break-all rounded bg-gray-100 p-3 font-mono" data-testid="sign-in-id">{done.signInEmail}</p>
        {done.generatedEmail && <p className="mt-2 text-sm text-amber-700">Write this down. You will need it every time you sign in.</p>}
        <a href="/login" className="mt-5 inline-block rounded bg-blue-600 px-4 py-2 text-white">Go to sign in</a>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-2xl font-semibold">Activate your staff account</h1>
      <p className="mt-2 text-sm text-gray-600">Enter the details from your invitation slip, then choose your own password.</p>
      {error && <div role="alert" className="mt-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      <form onSubmit={submit} className="mt-4 space-y-3 text-sm">
        <label className="block">Staff ID
          <input data-testid="act-staff-id" required autoComplete="off" value={staffNumber} onChange={e => setStaffNumber(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block">Invitation code
          <input data-testid="act-code" required autoComplete="off" placeholder="XXXXX-XXXXX" value={code} onChange={e => setCode(e.target.value)} className="mt-1 w-full rounded border px-3 py-2 font-mono uppercase" />
        </label>
        <label className="block">Choose a password (8+ characters: small letter, capital letter, number and symbol)
          <input data-testid="act-password" required type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <label className="block">Repeat the password
          <input data-testid="act-confirm" required type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
        </label>
        <button data-testid="act-submit" type="submit" disabled={busy} className="w-full rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">
          {busy ? 'Activating...' : 'Activate account'}
        </button>
      </form>
    </main>
  )
}
