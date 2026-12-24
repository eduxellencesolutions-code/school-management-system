'use client'

import { useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

export default function VerifyClient() {
  const t = useTranslations('verifyClient')
  const params = useSearchParams()
  const router = useRouter()
  const [state, setState] = useState<'checking' | 'successful' | 'pending' | 'failed' | 'error' | 'needs_review'>('checking')
  const [message, setMessage] = useState<string | null>(null)
  const [plan, setPlan] = useState<string | null>(null)

  useEffect(() => {
    const provider = params.get('provider')
    const ref = params.get('ref')
    const transactionId = params.get('transaction_id')

    if (!provider || !ref) {
      setState('error')
      setMessage(t('missingRef'))
      return
    }

    const url = `/api/billing/verify-status?provider=${provider}&ref=${ref}${transactionId ? `&transaction_id=${transactionId}` : ''}`

    let attempts = 0
    const maxAttempts = 5

    async function poll() {
      attempts++
      try {
        const res = await fetch(url)
        const data = await res.json()

        if (data.status === 'successful') {
          setState('successful')
          setPlan(data.plan ?? null)
          return
        }
        if (data.status === 'pending' && attempts < maxAttempts) {
          setTimeout(poll, 2000)
          return
        }
        if (data.status === 'needs_review') {
          setState('needs_review')
          setMessage(data.message ?? null)
          return
        }
        if (data.status === 'error') {
          setState('error')
          setMessage(data.message ?? t('verifyError'))
          return
        }
        setState(data.status === 'pending' ? 'pending' : 'failed')
      } catch {
        setState('error')
        setMessage(t('unreachable'))
      }
    }

    poll()
  }, [params, t])

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
      <div style={{ maxWidth: '440px', textAlign: 'center' }}>
        {state === 'checking' && (
          <>
            <h1 style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>{t('verifying')}</h1>
            <p style={{ color: '#666' }}>{t('verifyingSub')}</p>
          </>
        )}
        {state === 'successful' && (
          <>
            <h1 style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>{t('successTitle')}</h1>
            <p style={{ color: '#666' }}>
              {plan === 'solo_seats'
                ? 'Payment received. Your extra student seats for this term are ready, and you can generate reports now.'
                : plan === 'solo_lecturer_term' || plan === 'student_semester'
                ? 'Payment received. You can now generate reports for that period, and regenerate them at no extra charge.'
                : plan ? t('successWithPlan', { plan: plan.replace('_', ' ') }) : t('successGeneric')}
            </p>
            <Link href="/dashboard" style={{ color: '#2563eb' }}>{t('goDashboard')}</Link>
          </>
        )}
        {state === 'pending' && (
          <>
            <h1 style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>{t('pendingTitle')}</h1>
            <p style={{ color: '#666', marginBottom: '1.5rem' }}>{t('pendingBody')}</p>
            <Link href="/dashboard" style={{ color: '#2563eb' }}>{t('returnDashboard')}</Link>
          </>
        )}
        {state === 'needs_review' && (
          <>
            <h1 style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>{t('reviewTitle')}</h1>
            <p style={{ color: '#666', marginBottom: '1.5rem' }}>
              {message ?? t('reviewBody')}
            </p>
            <Link href="/dashboard" style={{ color: '#2563eb' }}>{t('returnDashboard')}</Link>
          </>
        )}
        {(state === 'failed' || state === 'error') && (
          <>
            <h1 style={{ fontSize: '1.4rem', marginBottom: '0.5rem' }}>
              {state === 'failed' ? t('failedTitle') : t('errorTitle')}
            </h1>
            <p style={{ color: '#666', marginBottom: '1.5rem' }}>
              {message ?? t('failedBody')}
            </p>
            <button onClick={() => router.back()} style={{ color: '#2563eb', background: 'none', border: 'none', cursor: 'pointer' }}>
              {t('tryAgain')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}