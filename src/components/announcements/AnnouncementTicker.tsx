'use client'
import { useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useTranslations, useLocale } from 'next-intl'
import { Megaphone, X } from 'lucide-react'

interface Announcement {
  id: string
  title: string
  body: string
  organization_id: string | null
  title_fr?: string | null
  body_fr?: string | null
  title_es?: string | null
  body_es?: string | null
  sys?: { key: string; dateIso?: string }
}

const PUBLIC_PATHS = ['/login', '/signup', '/access', '/forgot-password', '/reset-password', '/']

export default function AnnouncementTicker() {
  const t = useTranslations('ticker')
  const locale = useLocale()
  const pathname = usePathname()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [dismissedSession, setDismissedSession] = useState(false)
  const [loading, setLoading] = useState(true)
  const isPublicPath = PUBLIC_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))

  useEffect(() => {
    if (isPublicPath) {
      setLoading(false)
      return
    }

    const timer = setTimeout(() => {
      fetch('/api/announcements/active')
        .then(r => (r.ok ? r.json() : { announcements: [] }))
        .then(data => setAnnouncements(data.announcements ?? []))
        .catch(() => setAnnouncements([]))
        .finally(() => setLoading(false))
    }, 800)

    return () => clearTimeout(timer)
  }, [isPublicPath])

  if (isPublicPath || loading || dismissedSession || announcements.length === 0) return null

  // System messages are translated here; announcements typed by staff stay as written.
  function line(a: Announcement): string {
    if (a.sys && t.has(`${a.sys.key}.title` as any)) {
      const date = a.sys.dateIso
        ? new Date(a.sys.dateIso).toLocaleDateString(locale, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
        : ''
      return `${t(`${a.sys.key}.title` as any)} — ${t(`${a.sys.key}.body` as any, { date })}`
    }
    const title = (locale === 'fr' && a.title_fr) || (locale === 'es' && a.title_es) || a.title
    const body = (locale === 'fr' && a.body_fr) || (locale === 'es' && a.body_es) || a.body
    return `${title} — ${body}`
  }

  const combined = announcements.map(line).join('     \u2022     ')

  return (
    <div className="sticky top-0 z-50 bg-brand-600 text-white overflow-hidden flex items-center h-9 w-full max-w-full">
      <div className="flex items-center gap-2 px-3 shrink-0 bg-brand-700 h-full z-10">
        <Megaphone size={14} />
      </div>
      <div className="flex-1 min-w-0 overflow-hidden whitespace-nowrap relative h-full flex items-center">
        <div className="inline-block animate-[ticker_30s_linear_infinite] whitespace-nowrap text-sm font-medium px-4">
          {combined}
          <span className="px-8">{'\u2022'}</span>
          {combined}
        </div>
      </div>
      <button
        onClick={() => setDismissedSession(true)}
        className="shrink-0 px-3 h-full flex items-center hover:bg-brand-700 transition-colors"
        aria-label={t('dismiss' as any)}
      >
        <X size={14} />
      </button>
      <style>{`
        @keyframes ticker {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  )
}