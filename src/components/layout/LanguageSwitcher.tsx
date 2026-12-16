'use client'
import { useLocale } from 'next-intl'
import { useRouter, usePathname } from '@/i18n/navigation'
import { createClient } from '@/lib/supabase/client'

const LABELS: Record<string, string> = { en: 'English', fr: 'Français' }

export default function LanguageSwitcher({ supported = ['en', 'fr'] }: { supported?: string[] }) {
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()

  async function change(next: string) {
    try {
      await createClient().rpc('set_my_locale', { p_locale: next })
    } catch {
      // DB locale persistence is optional — ignore failures for anonymous users
    }
    router.replace(pathname, { locale: next })
  }

  return (
    <select className="input" value={locale} onChange={e => change(e.target.value)} aria-label="Language">
      {supported.map(l => <option key={l} value={l}>{LABELS[l] ?? l}</option>)}
    </select>
  )
}