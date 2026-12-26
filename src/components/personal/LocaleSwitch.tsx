'use client'

import { usePathname } from 'next/navigation'

const LOCALES: [string, string][] = [['en', 'EN'], ['fr', 'FR'], ['es', 'ES']]

export default function LocaleSwitch() {
  const pathname = usePathname() || '/'
  return (
    <span className="flex items-center gap-1 text-xs">
      {LOCALES.map(([code, label]) => (
        <a key={code} href={`/api/personal/locale?l=${code}&next=${encodeURIComponent(pathname)}`} className="px-1.5 py-0.5 rounded text-ink-muted hover:bg-surface-100 hover:text-ink">{label}</a>
      ))}
    </span>
  )
}