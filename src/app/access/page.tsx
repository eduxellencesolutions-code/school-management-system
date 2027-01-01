'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import LocaleSwitcher from '@/components/i18n/LocaleSwitcher'

export default function ParentAccessPage() {
  const tx = useTranslations('auto.accessPage')
  const t = useTranslations('parentAccess')
  const [mode, setMode] = useState<'signin' | 'request'>('signin')
  const [identifier, setIdentifier] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function signIn(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/parents/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, code }),
      })
      const data = await res.json().catch(() => ({}))
      if (data.success && data.actionLink) {
        window.location.href = data.actionLink
        return
      }
      setError(res.status === 429 ? t('locked') : res.status >= 500 ? t('unavailable') : t('err'))
    } catch {
      setError(t('unavailable'))
    }
    setLoading(false)
  }

  async function requestCode(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/parents/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      })
      if (res.status === 429) setError(t('locked'))
      else if (res.status >= 500) setError(t('unavailable'))
      else setNotice(t('requestSent'))
    } catch {
      setError(t('unavailable'))
    }
    setLoading(false)
  }

  const inputClass = 'border border-surface-200 rounded px-3 py-2.5 text-sm w-full'

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-4">
      <div className="card p-8 w-full max-w-sm">
        <div className="flex justify-end mb-3"><LocaleSwitcher /></div>
        <h1 className="text-lg font-bold text-ink text-center mb-1">{tx('eduxellenceResults')}</h1>
        <p className="text-sm text-ink-muted text-center mb-6">
          {mode === 'signin' ? t('prompt') : t('requestPrompt')}
        </p>

        {mode === 'signin' ? (
          <form onSubmit={signIn} className="flex flex-col gap-3">
            <label className="text-xs font-medium text-ink-muted">{t('identifierLabel')}</label>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={t('identifierPlaceholder')}
              autoComplete="username"
              autoFocus
              className={inputClass}
            />
            <label className="text-xs font-medium text-ink-muted">{t('codeLabel')}</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. K7M2QX4P"
              maxLength={8}
              autoComplete="one-time-code"
              className="border border-surface-200 rounded px-3 py-2.5 text-center text-lg font-mono tracking-widest uppercase"
            />
            {error && <p className="text-xs text-red-600 text-center">{error}</p>}
            <button
              type="submit"
              disabled={loading || identifier.trim().length < 5 || code.length < 4}
              className="btn-primary btn flex items-center justify-center gap-1.5"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : null}
              {loading ? t('verifying') : t('view')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('request'); setError(null); setNotice(null) }}
              className="text-xs text-ink-muted underline text-center"
            >
              {t('requestCode')}
            </button>
          </form>
        ) : (
          <form onSubmit={requestCode} className="flex flex-col gap-3">
            <label className="text-xs font-medium text-ink-muted">{t('identifierLabel')}</label>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={t('identifierPlaceholder')}
              autoComplete="username"
              autoFocus
              className={inputClass}
            />
            {error && <p className="text-xs text-red-600 text-center">{error}</p>}
            {notice && <p className="text-xs text-green-700 text-center">{notice}</p>}
            <button
              type="submit"
              disabled={loading || identifier.trim().length < 5}
              className="btn-primary btn flex items-center justify-center gap-1.5"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : null}
              {loading ? t('requesting') : t('requestCode')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('signin'); setError(null); setNotice(null) }}
              className="text-xs text-ink-muted underline text-center"
            >
              {t('backToSignIn')}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
