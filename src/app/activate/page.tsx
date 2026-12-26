'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'

const field = 'w-full border border-surface-200 rounded px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500'

export default function ActivateLearnerPage() {
  const t = useTranslations('activateLearnerPage')
  const router = useRouter()
  const [admissionNumber, setAdmissionNumber] = useState('')
  const [token, setToken] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) { setError(t('errPassword')); return }
    if (password !== confirm) { setError(t('errMismatch')); return }
    setBusy(true)
    try {
      const res = await fetch('/api/learner/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ admissionNumber, token, email, password }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { setError(json.error ?? t('errFailed')); return }

      const supabase = createClient()
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
      if (signInError) { router.push('/login'); return }
      router.push('/student')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-surface-50 flex items-center justify-center px-4 py-10">
      <form onSubmit={submit} className="w-full max-w-md bg-white border border-surface-200 rounded-lg p-8 space-y-4">
        <div>
          <h1 className="text-lg font-semibold text-ink">{t('title')}</h1>
          <p className="text-sm text-ink-muted mt-1">{t('subtitle')}</p>
        </div>

        <label className="block text-sm font-medium text-ink">
          {t('admissionNumber')}
          <input className={field + ' mt-1'} value={admissionNumber} onChange={(e) => setAdmissionNumber(e.target.value)} required autoComplete="off" />
        </label>
        <label className="block text-sm font-medium text-ink">
          {t('activationCode')}
          <input className={field + ' mt-1'} value={token} onChange={(e) => setToken(e.target.value)} required autoComplete="off" />
        </label>
        <label className="block text-sm font-medium text-ink">
          {t('email')}
          <input type="email" className={field + ' mt-1'} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="block text-sm font-medium text-ink">
          {t('password')}
          <input type="password" className={field + ' mt-1'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
        </label>
        <label className="block text-sm font-medium text-ink">
          {t('confirmPassword')}
          <input type="password" className={field + ' mt-1'} value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" />
        </label>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <button type="submit" disabled={busy} className="w-full rounded bg-brand-500 text-white text-sm font-medium py-2.5 disabled:opacity-60">
          {busy ? t('activating') : t('submit')}
        </button>
      </form>
    </div>
  )
}