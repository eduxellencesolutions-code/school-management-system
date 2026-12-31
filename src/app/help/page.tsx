'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Menu, X } from 'lucide-react'
import { useTranslations as useTx } from 'next-intl'

const SECTION_KEYS = [
  'gettingStarted',
  'schoolSetup',
  'studentsClasses',
  'subjectsGrading',
  'results',
  'attendance',
  'homework',
  'fees',
  'parentPortal',
  'promotion',
  'staffPermissions',
  'subscriptionPlans',
  'troubleshooting',
  'faq',
] as const

export default function HelpPage() {
  const tx = useTx('auto.helpPage')
  const t = useTranslations('helpPage')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  return (
    <div className="min-h-screen bg-white">
      <nav className="border-b border-surface-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link href="/" className="font-bold text-xl text-ink">
            {tx('eduxellence')} <span className="text-brand-500">{tx('results')}</span>
          </Link>
          <div className="hidden sm:flex items-center gap-4">
            <Link href="/login" className="btn-secondary btn-sm btn">{t('signIn')}</Link>
            <Link href="/signup" className="btn-primary btn-sm btn">{t('getStarted')}</Link>
          </div>
          <button
            className="sm:hidden text-ink-muted"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label={t('toggleMenu')}
          >
            {mobileNavOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {mobileNavOpen && (
          <div className="sm:hidden max-w-6xl mx-auto mt-3 flex flex-col gap-2 pb-2">
            <Link href="/login" className="btn-secondary btn-sm btn w-full">{t('signIn')}</Link>
            <Link href="/signup" className="btn-primary btn-sm btn w-full">{t('getStarted')}</Link>
          </div>
        )}
      </nav>

      <div className="max-w-6xl mx-auto px-6 py-12">
        <div className="mb-10">
          <h1 className="text-3xl font-bold text-ink">{t('title')}</h1>
          <p className="text-ink-muted mt-2">{t('subtitle')}</p>
        </div>

        <div className="flex flex-col md:flex-row gap-10">
          <aside className="md:w-56 flex-shrink-0">
            <nav className="md:sticky md:top-8 flex flex-row md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-2 md:pb-0">
              {SECTION_KEYS.map((key) => (
                <a
                  key={key}
                  href={`#${key}`}
                  className="text-sm text-ink-muted hover:text-brand-600 whitespace-nowrap px-2 py-1.5 rounded hover:bg-surface-50 transition-colors"
                >
                  {t(`sectionTitles.${key}`)}
                </a>
              ))}
            </nav>
          </aside>

          <div className="flex-1 flex flex-col gap-12">
            {SECTION_KEYS.map((key) => {
              const content = t.raw(`sections.${key}`) as string[]
              return (
                <section key={key} id={key} className="scroll-mt-8">
                  <h2 className="text-xl font-semibold text-ink mb-3">{t(`sectionTitles.${key}`)}</h2>
                  <div className="flex flex-col gap-2">
                    {content.map((p, i) => (
                      <p key={i} className="text-sm text-ink-muted leading-relaxed">{p}</p>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}