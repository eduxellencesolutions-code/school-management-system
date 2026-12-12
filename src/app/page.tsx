// src/app/page.tsx
import Link from 'next/link'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { BRAND } from '@/lib/brand'
import LocaleSwitcher from '@/components/i18n/LocaleSwitcher'

export const metadata: Metadata = {
  title: 'Eduxellence Results | Academic Operating System for Schools & Higher Institutions',
  description:
    'A connected academic operating system for schools, universities, polytechnics and colleges \u2014 admissions, curriculum, course registration, attendance, results, approvals and institutional records in one platform.',
  keywords: [
    'school management system', 'university management system', 'tertiary results platform',
    'academic ERP', 'student information system', 'course registration software',
    'CGPA calculator', 'result management system', 'eduxellence results',
  ],
  openGraph: {
    title: 'Eduxellence Results | The Academic Operating System for Modern Education Institutions',
    description:
      'From admission to academic record \u2014 one connected platform for schools, universities, polytechnics and colleges.',
    url: 'https://results.eduxellence.org',
    siteName: 'Eduxellence Results',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Eduxellence Results | Academic Operating System',
    description: 'One connected platform for schools and higher institutions \u2014 from admission to academic record.',
  },
}

const BULLET = '\u2022'
const ARROW = '\u2192'
const CHECK = '\u2713'

const TERTIARY = [
  { id: 'faculty', icon: '\uD83C\uDFDB\uFE0F' },
  { id: 'programmes', icon: '\uD83D\uDCDA' },
  { id: 'admission', icon: '\uD83D\uDCE5' },
  { id: 'cohorts', icon: '\uD83C\uDF93' },
  { id: 'registration', icon: '\uD83D\uDCDD' },
  { id: 'approval', icon: '\u2705' },
  { id: 'gpa', icon: '\uD83D\uDCC8' },
  { id: 'deadlines', icon: '\uD83D\uDD14' },
  { id: 'publication', icon: '\uD83D\uDCC4' },
]

const FEATURES = [
  { id: 'autosave', icon: '\u26A1' },
  { id: 'calc', icon: '\uD83E\uDDEE' },
  { id: 'broadsheet', icon: '\uD83D\uDCCA' },
  { id: 'reports', icon: '\uD83D\uDCC4' },
  { id: 'bulk', icon: '\uD83D\uDCE5' },
  { id: 'ai', icon: '\uD83E\uDD16' },
  { id: 'attendance', icon: '\uD83D\uDCC5' },
  { id: 'affective', icon: '\uD83C\uDFAD' },
  { id: 'homework', icon: '\uD83D\uDCDD' },
  { id: 'fees', icon: '\uD83D\uDCB0' },
  { id: 'parent', icon: '\uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67' },
  { id: 'promotion', icon: '\uD83C\uDF93' },
  { id: 'lock', icon: '\uD83D\uDD12' },
  { id: 'roles', icon: '\uD83D\uDEE1\uFE0F' },
  { id: 'announcements', icon: '\uD83D\uDCE2' },
]

const SECURITY = [
  { id: 'isolation', icon: '\uD83D\uDD10' },
  { id: 'roles', icon: '\uD83D\uDC65' },
  { id: 'audit', icon: '\uD83D\uDCDC' },
  { id: 'lock', icon: '\uD83D\uDD12' },
  { id: 'domains', icon: '\uD83C\uDF10' },
  { id: 'auth', icon: '\uD83D\uDEE1\uFE0F' },
]

export default async function LandingPage() {
  const t = await getTranslations('landing')
  const list = (key: string): string[] => {
    const v = t.raw(key) as unknown
    return Array.isArray(v) ? (v as string[]) : []
  }

  const ecosystem = [
    ...FEATURES.slice(0, 4).map((f) => ({ icon: f.icon, title: t(`features.${f.id}.title`) })),
    ...TERTIARY.slice(0, 4).map((f) => ({ icon: f.icon, title: t(`tertiary.${f.id}.title`) })),
  ]

  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <nav className="border-b border-surface-200 px-4 sm:px-6 py-4 sticky top-0 bg-white/90 backdrop-blur-sm z-50">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="font-bold text-lg sm:text-xl text-ink shrink-0">
            Eduxellence <span className="text-brand-500">Results</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-6">
            <Link href="#schools" className="hidden md:inline text-sm text-ink-muted hover:text-ink transition-colors">{t('schools')}</Link>
            <Link href="#higher-education" className="hidden md:inline text-sm text-ink-muted hover:text-ink transition-colors">{t('higherEducation')}</Link>
            <Link href="#pricing" className="hidden md:inline text-sm text-ink-muted hover:text-ink transition-colors">{t('pricing')}</Link>
            <Link href="#contact" className="hidden md:inline text-sm text-ink-muted hover:text-ink transition-colors">{t('contact')}</Link>
            <LocaleSwitcher />
            <Link href="/login" className="btn-secondary btn-sm btn whitespace-nowrap">{t('signIn')}</Link>
            <Link href="/signup" className="btn-primary btn-sm btn whitespace-nowrap">{t('getStarted')}</Link>
          </div>
        </div>
      </nav>

      {/* 1. Hero */}
      <section className="max-w-6xl mx-auto px-6 pt-20 pb-16 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-50 text-brand-600 rounded-full text-xs font-medium mb-6">
          <span className="w-1.5 h-1.5 bg-brand-500 rounded-full" />
          {t('hero.badge')}
        </div>
        <h1 className="text-4xl sm:text-6xl font-bold text-ink leading-tight tracking-tight mb-6">
          {t('hero.title1')}<br />
          <span className="text-brand-500">{t('hero.title2')}</span>
        </h1>
        <p className="text-lg text-ink-muted max-w-2xl mx-auto mb-10 leading-relaxed">{t('hero.sub')}</p>
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link href="/signup" className="btn-primary btn-lg btn">{t('hero.startFree')}</Link>
          <Link href="#higher-education" className="btn-secondary btn-lg btn">{t('hero.exploreHE')}</Link>
        </div>
      </section>

      {/* 2. Built for */}
      <section className="border-y border-surface-200 bg-surface-50 py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-2 text-sm font-medium text-ink-muted">
          <span>{t('audience.schools')}</span>
          <span className="text-surface-200">{BULLET}</span>
          <span>{t('audience.universities')}</span>
          <span className="text-surface-200">{BULLET}</span>
          <span>{t('audience.polytechnics')}</span>
          <span className="text-surface-200">{BULLET}</span>
          <span>{t('audience.colleges')}</span>
          <span className="text-surface-200">{BULLET}</span>
          <span>{t('audience.providers')}</span>
        </div>
      </section>

      {/* 3. One platform */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-ink mb-3">{t('platform.title')}</h2>
          <p className="text-ink-muted max-w-xl mx-auto">{t('platform.sub')}</p>
        </div>
        <div className="grid md:grid-cols-2 gap-8">
          <div className="card p-6">
            <div className="text-xs font-semibold text-brand-600 uppercase tracking-wider mb-3">{t('schools')}</div>
            <ul className="space-y-2 text-sm text-ink-muted">
              {list('platform.schoolItems').map((item) => (
                <li key={item}>{BULLET} {item}</li>
              ))}
            </ul>
          </div>
          <div className="card p-6 border-brand-200">
            <div className="text-xs font-semibold text-brand-600 uppercase tracking-wider mb-3">{t('platform.heLabel')}</div>
            <ul className="space-y-2 text-sm text-ink-muted">
              {list('platform.heItems').map((item) => (
                <li key={item}>{BULLET} {item.replace('->', ARROW)}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 4. Connected operations */}
      <section className="bg-surface-50 border-y border-surface-200 py-20">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-ink mb-3">{t('connected.title')}</h2>
            <p className="text-ink-muted max-w-xl mx-auto">{t('connected.sub')}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-medium">
            {list('connected.steps').map((step, i, arr) => (
              <div key={step} className="flex items-center gap-2">
                <span className="px-3 py-1.5 bg-white border border-surface-200 rounded-full text-ink shadow-card">{step}</span>
                {i < arr.length - 1 && <span className="text-brand-400">{ARROW}</span>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Higher Education */}
      <section id="higher-education" className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-12">
          <span className="inline-block text-xs font-semibold text-brand-600 bg-brand-50 px-3 py-1 rounded-full mb-4">{t('he.badge')}</span>
          <h2 className="text-3xl font-bold text-ink mb-3">{t('he.title')}</h2>
          <p className="text-ink-muted max-w-2xl mx-auto">{t('he.sub')}</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-10">
          {TERTIARY.map((f) => (
            <div key={f.id} className="card p-5">
              <div className="text-2xl mb-3">{f.icon}</div>
              <h3 className="font-semibold text-ink mb-2">{t(`tertiary.${f.id}.title`)}</h3>
              <p className="text-sm text-ink-muted leading-relaxed">{t(`tertiary.${f.id}.description`)}</p>
            </div>
          ))}
        </div>
        <div className="text-center">
          <Link href="/pricing/higher-institutions" className="btn-primary btn-lg btn">{t('he.pricingCta')}</Link>
        </div>
      </section>

      {/* 6. School Management */}
      <section id="schools" className="max-w-6xl mx-auto px-6 py-20 border-t border-surface-200">
        <h2 className="text-2xl font-bold text-center text-ink mb-3">{t('schoolSection.title')}</h2>
        <p className="text-center text-ink-muted mb-12 max-w-xl mx-auto">{t('schoolSection.sub')}</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((f) => (
            <div key={f.id} className="card p-5">
              <div className="text-2xl mb-3">{f.icon}</div>
              <h3 className="font-semibold text-ink mb-2">{t(`features.${f.id}.title`)}</h3>
              <p className="text-sm text-ink-muted leading-relaxed">{t(`features.${f.id}.description`)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Institutional scale */}
      <section className="bg-ink py-20">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-white mb-3">{t('scale.title')}</h2>
            <p className="text-white/60 max-w-xl mx-auto">{t('scale.sub')}</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {list('scale.items').map((c) => (
              <div key={c} className="text-sm text-white/80 flex items-start gap-2">
                <span className="text-brand-400 mt-0.5">{CHECK}</span> {c}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Spreadsheet chaos */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-ink mb-3">{t('chaos.title')}</h2>
        </div>
        <div className="grid md:grid-cols-2 gap-8">
          <div className="card p-6">
            <div className="text-xs font-semibold text-red-500 uppercase tracking-wider mb-4">{t('chaos.without')}</div>
            <ul className="space-y-2 text-sm text-ink-muted">
              {list('chaos.withoutItems').map((item) => (
                <li key={item}>{BULLET} {item}</li>
              ))}
            </ul>
          </div>
          <div className="card p-6 border-brand-200">
            <div className="text-xs font-semibold text-brand-600 uppercase tracking-wider mb-4">{t('chaos.with')}</div>
            <ul className="space-y-2 text-sm text-ink-muted">
              {list('chaos.withItems').map((item) => (
                <li key={item}>{BULLET} {item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 9. Feature ecosystem */}
      <section className="bg-surface-50 border-y border-surface-200 py-20">
        <div className="max-w-6xl mx-auto px-6">
          <h2 className="text-3xl font-bold text-center text-ink mb-12">{t('ecosystem.title')}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ecosystem.map((f) => (
              <div key={f.title} className="bg-white rounded-lg p-4 border border-surface-200 shadow-card hover:shadow-modal transition-shadow">
                <div className="text-xl mb-2">{f.icon}</div>
                <h3 className="font-medium text-sm text-ink">{f.title}</h3>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 10. Security & governance */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-ink mb-3">{t('security.title')}</h2>
          <p className="text-ink-muted max-w-xl mx-auto">{t('security.sub')}</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {SECURITY.map((s) => (
            <div key={s.id} className="card p-5">
              <div className="text-2xl mb-3">{s.icon}</div>
              <h3 className="font-semibold text-ink mb-2">{t(`security.${s.id}.title`)}</h3>
              <p className="text-sm text-ink-muted leading-relaxed">{t(`security.${s.id}.description`)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 11. Pricing */}
      <section id="pricing" className="max-w-6xl mx-auto px-6 py-20 border-t border-surface-200">
        <h2 className="text-2xl font-bold text-center text-ink mb-3">
          {t('pricingSection.title')}
        </h2>
        <p className="text-center text-ink-muted mb-12 max-w-2xl mx-auto">
          {t('pricingSection.sub')}
        </p>

        {/* Pricing formula cards */}
        <div className="grid md:grid-cols-3 gap-6 mb-12">
          {/* Standard African */}
          <div className="card p-6 border-2 border-brand-200">
            <div className="text-xs font-semibold text-brand-600 uppercase tracking-wider mb-2">
              {t('formulaPricing.standardAfrica.label')}
            </div>
            <div className="text-3xl font-bold text-ink mb-1">$0.35</div>
            <div className="text-sm text-ink-muted mb-4">{t('formulaPricing.perStudentTerm')}</div>
            <div className="text-sm text-ink-muted mb-4">
              {t('formulaPricing.minimumPrefix')} <strong className="text-ink">$15</strong> {t('formulaPricing.perTerm')}
            </div>
            <div className="text-xs text-ink-faint pt-4 border-t">
              {t('formulaPricing.examplePrefix')} 200 {t('formulaPricing.students')} = <strong>$70/{t('formulaPricing.term')}</strong>
            </div>
          </div>

          {/* International */}
          <div className="card p-6 border-2 border-brand-200">
            <div className="text-xs font-semibold text-brand-600 uppercase tracking-wider mb-2">
              {t('formulaPricing.international.label')}
            </div>
            <div className="text-3xl font-bold text-ink mb-1">$1.00</div>
            <div className="text-sm text-ink-muted mb-4">{t('formulaPricing.perStudentTerm')}</div>
            <div className="text-sm text-ink-muted mb-4">
              {t('formulaPricing.minimumPrefix')} <strong className="text-ink">$50</strong> {t('formulaPricing.perTerm')}
            </div>
            <div className="text-xs text-ink-faint pt-4 border-t">
              {t('formulaPricing.examplePrefix')} 200 {t('formulaPricing.students')} = <strong>$200/{t('formulaPricing.term')}</strong>
            </div>
          </div>

          {/* Economy */}
          <div className="card p-6 border-2 border-brand-200">
            <div className="text-xs font-semibold text-brand-600 uppercase tracking-wider mb-2">
              {t('formulaPricing.economy.label')}
            </div>
            <div className="text-3xl font-bold text-ink mb-1">$0.25</div>
            <div className="text-sm text-ink-muted mb-4">{t('formulaPricing.perStudentTerm')}</div>
            <div className="text-sm text-ink-muted mb-4">
              {t('formulaPricing.economyNote')}
            </div>
            <div className="text-xs text-ink-faint pt-4 border-t">
              {t('formulaPricing.examplePrefix')} 1,000 {t('formulaPricing.students')} = <strong>$250/{t('formulaPricing.term')}</strong>
            </div>
          </div>
        </div>

        {/* Key facts */}
        <div className="bg-surface-50 rounded-lg p-8 mb-12">
          <div className="grid md:grid-cols-3 gap-6 text-sm">
            <div>
              <div className="font-semibold text-ink mb-2">{CHECK} {t('formulaPricing.facts.allFeatures.title')}</div>
              <div className="text-ink-muted">{t('formulaPricing.facts.allFeatures.desc')}</div>
            </div>
            <div>
              <div className="font-semibold text-ink mb-2">{CHECK} {t('formulaPricing.facts.freeSetup.title')}</div>
              <div className="text-ink-muted">{t('formulaPricing.facts.freeSetup.desc')}</div>
            </div>
            <div>
              <div className="font-semibold text-ink mb-2">{CHECK} {t('formulaPricing.facts.localCurrency.title')}</div>
              <div className="text-ink-muted">{t('formulaPricing.facts.localCurrency.desc')}</div>
            </div>
          </div>
        </div>

        {/* Annual discount note */}
        <div className="text-center mb-12">
          <p className="text-sm text-ink-muted">
            <strong className="text-ink">{t('formulaPricing.annualDiscountBold')}</strong> {t('formulaPricing.annualDiscountRest')}
          </p>
        </div>

        {/* Tertiary CTA */}
        <div className="card p-8 bg-surface-50 border-brand-200 text-center">
          <div className="text-xs font-semibold text-brand-600 uppercase tracking-wider mb-2">{t('pricingSection.heLabel')}</div>
          <h3 className="text-xl font-bold text-ink mb-2">{t('pricingSection.heTitle')}</h3>
          <p className="text-sm text-ink-muted max-w-xl mx-auto mb-6">{t('pricingSection.heSub')}</p>
          <Link href="/pricing/higher-institutions" className="btn-primary btn btn-lg">{t('pricingSection.heCta')}</Link>
        </div>
      </section>

      {/* 12. Final CTA */}
      <section className="bg-brand-500 py-20">
        <div className="max-w-3xl mx-auto px-6 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">{t('finalCta.title')}</h2>
          <p className="text-white/80 mb-10">{t('finalCta.sub')}</p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <Link href="/signup" className="btn-lg btn bg-white text-brand-600 hover:bg-white/90">{t('finalCta.start')}</Link>
            <Link href="/pricing/higher-institutions" className="btn-lg btn border border-white text-white hover:bg-white/10">{t('finalCta.explore')}</Link>
            <Link href="/founding-institutions/apply" className="btn-lg btn border border-white text-white hover:bg-white/10">{t('finalCta.talk')}</Link>
          </div>
        </div>
      </section>

      {/* 13. Contact & Support */}
      <section id="contact" aria-labelledby="support-heading" className="max-w-6xl mx-auto px-6 py-20 scroll-mt-20">
        <div className="text-center mb-10">
          <span className="inline-block text-xs font-semibold text-brand-600 bg-brand-50 px-3 py-1 rounded-full mb-4">{t('contactSection.badge')}</span>
          <h2 id="support-heading" className="text-3xl font-bold text-ink mb-3">{t('contactSection.title')}</h2>
          <p className="text-ink-muted max-w-xl mx-auto">{t('contactSection.sub')}</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
          <a
            href={`tel:${BRAND.phoneTel}`}
            className="card p-6 text-center hover:shadow-modal transition-shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            <div className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2">{t('contactSection.phone')}</div>
            <div className="text-lg font-semibold text-ink">{BRAND.phoneDisplay}</div>
          </a>
          <a
            href={`mailto:${BRAND.email}`}
            className="card p-6 text-center hover:shadow-modal transition-shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            <div className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2">{t('contactSection.email')}</div>
            <div className="text-base sm:text-lg font-semibold text-ink break-all">{BRAND.email}</div>
          </a>
        </div>
      </section>
    </div>
  )
}
