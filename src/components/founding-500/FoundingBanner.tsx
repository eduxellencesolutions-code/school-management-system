'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'

interface Status {
  eligible: boolean
  qualifying_price?: number
}

export default function FoundingBanner() {
  const t = useTranslations('founding')
  const [status, setStatus] = useState<Status | null>(null)

  useEffect(() => {
    fetch('/api/founding-500/status')
      .then(res => res.json())
      .then(setStatus)
      .catch(() => setStatus({ eligible: false }))
  }, [])

  if (!status?.eligible) return null // not eligible, already enrolled, or campaign closed

  const price = '\u20A6' + (status.qualifying_price?.toLocaleString() ?? '')
  const title = t.has('title') ? t('title') : 'Founding 500 offer'
  const body = t.has('payLater')
    ? t('payLater', { price })
    : `Your school qualifies for the Founding 500 introductory offer. Pay ${price} for your first term when you generate results. Nothing is due now.`

  return (
    <div role="status" style={{ background: '#fff8e1', border: '2px solid #f5c518', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.5rem' }}>
      <h3 style={{ fontWeight: 700, marginBottom: '0.4rem' }}>{'\uD83C\uDF89'} {title}</h3>
      <p style={{ fontSize: '0.85rem', color: '#555', marginBottom: '0.6rem' }}>{body}</p>
      <Link href="/founding-500" style={{ fontSize: '0.85rem', fontWeight: 600, textDecoration: 'underline' }}>How the offer works</Link>
    </div>
  )
}
