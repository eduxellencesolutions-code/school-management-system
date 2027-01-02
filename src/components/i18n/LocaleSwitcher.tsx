'use client'

import React from 'react'
import { useLocale } from 'next-intl'
import { useTranslations as useTx } from 'next-intl'

const buildLOCALES = (tx: (key: any) => string) => ([
  { code: 'en', label: tx('english') },
  { code: 'fr', label: tx('franAis') },
  { code: 'es', label: tx('espaOl') },
])

export default function LocaleSwitcher() {
  const tx = useTx('auto.componentsI18nLocaleSwitcher')
  const LOCALES = buildLOCALES(tx)
  const locale = useLocale()

  function change(next: string) {
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; SameSite=Lax`
    window.location.reload()
  }

  return (
    <label style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      padding: '5px 10px',
      background: '#ffffff',
      border: '2px solid #1C6EF2',
      borderRadius: 8,
      boxShadow: '0 1px 3px rgba(0,0,0,.2)',
    }}>
      <span aria-hidden="true" style={{ fontSize: '1rem', lineHeight: 1 }}>🌐</span>
      <select
        aria-label={tx('languageSwitcher')}
        value={locale}
        onChange={(e) => change(e.target.value)}
        style={{
          background: 'transparent',
          color: '#111111',
          border: 'none',
          outline: 'none',
          fontSize: '0.85rem',
          fontWeight: 700,
          cursor: 'pointer',
          fontFamily: 'inherit',
        }}
      >
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code} style={{ color: '#111', background: '#fff' }}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  )
}