'use client'
import { useLocale } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

const buildLABELS = (tx: (key: any) => string): Record<string, string> => ({ en: tx('english'), fr: tx('franAis') })

export default function LanguageSwitcher({ supported = ['en', 'fr'] }: { supported?: string[] }) {
  const tx = useTx('auto.componentsLayoutLanguageSwitcher')
  const LABELS = buildLABELS(tx)
  const locale = useLocale()

  async function change(next: string) {
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`
    try {
      await createClient().rpc('set_my_locale', { p_locale: next })
    } catch {
      // ignore failures for anonymous visitors and parents
    }
    window.location.reload()
  }

  return (
    <select className="input" value={locale} onChange={e => change(e.target.value)} aria-label={tx('language')}>
      {supported.map(l => <option key={l} value={l}>{LABELS[l] ?? l}</option>)}
    </select>
  )
}