'use client'

import React from 'react'
import { useLocale } from 'next-intl'
import { useRouter } from 'next/navigation'

const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Fran\u00e7ais' },
  { code: 'es', label: 'Espa\u00f1ol' },
]

export default function LocaleSwitcher() {
  const locale = useLocale()
  const router = useRouter()

  function change(next: string) {
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; SameSite=Lax`
    router.refresh()
  }

  return (
    <label
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '5px 10px',
        background: '#ffffff',
        border: '2px solid #1C6EF2',
        borderRadius: 8,
        boxShadow: '0 1px 3px rgba(0,0,0,.2)',
      }}
    >
      <span aria-hidden="true" style={{ fontSize: '1rem', lineHeight: 1 }}>{'\uD83C\uDF10'}</span>
      <select
        aria-label="Language switcher"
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