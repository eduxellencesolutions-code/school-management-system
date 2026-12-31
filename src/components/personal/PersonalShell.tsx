import Link from 'next/link'
import type { ReactNode } from 'react'
import LocaleSwitch from '@/components/personal/LocaleSwitch'
import { useTranslations as useTx } from 'next-intl'

export default function PersonalShell({ title, name, links, signOutLabel = 'Sign out', children }: {
  title: string
  name: string
  links: { href: string; label: string }[]
  signOutLabel?: string
  children: ReactNode
}) {
  const tx = useTx('auto.componentsPersonalPersonalShell')
  return (
    <div className="min-h-screen bg-surface-50">
      <header className="bg-white border-b border-surface-200 print:hidden">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-ink-faint">{tx('eduxellenceResults')}</p>
            <p className="font-semibold text-ink">{title}</p>
          </div>
          <nav className="flex flex-wrap gap-1 text-sm">
            {links.map(l => <Link key={l.href} href={l.href} className="px-3 py-1.5 rounded text-ink-muted hover:bg-surface-50 hover:text-ink">{l.label}</Link>)}
          </nav>
          <div className="flex items-center gap-3 text-sm text-ink-muted">
            <LocaleSwitch />
            <span>{name}</span>
            <Link href="/logout" className="hover:underline">{signOutLabel}</Link>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">{children}</main>
    </div>
  )
}