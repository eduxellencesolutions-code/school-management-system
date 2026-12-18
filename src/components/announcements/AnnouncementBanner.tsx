'use client'

import { useState, useEffect } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Megaphone, X } from 'lucide-react'

interface Announcement {
  id: string
  title: string
  body: string
  organization_id: string | null
  created_at: string
  expires_at: string | null
  title_fr?: string | null
  body_fr?: string | null
  title_es?: string | null
  body_es?: string | null
  sys?: { key: string; dateIso?: string }
}

export default function AnnouncementBanner() {
  const t = useTranslations('announce')
  const tTicker = useTranslations('ticker')
  const locale = useLocale()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/announcements/active')
      .then(r => r.json())
      .then(data => setAnnouncements(data.announcements ?? []))
      .finally(() => setLoading(false))

    try {
      const stored = localStorage.getItem('dismissedAnnouncements')
      if (stored) setDismissed(new Set(JSON.parse(stored)))
    } catch {
      // ignore
    }
  }, [])

  function dismiss(id: string) {
    const next = new Set(dismissed)
    next.add(id)
    setDismissed(next)
    try {
      localStorage.setItem('dismissedAnnouncements', JSON.stringify([...next]))
    } catch {
      // ignore
    }
  }

  if (loading) return null

  const visible = announcements.filter(a => !dismissed.has(a.id))
  if (visible.length === 0) return null

  // Helper: render the display title and body for an announcement
  function renderText(a: Announcement): { title: string; body: string } {
    // 1. If it's a system announcement with a known i18n key → translate
    if (a.sys?.key) {
      const titleKey = `${a.sys.key}.title` as const
      const bodyKey = `${a.sys.key}.body` as const
      if (tTicker.has(titleKey) && tTicker.has(bodyKey)) {
        const date = a.sys.dateIso
          ? new Date(a.sys.dateIso).toLocaleDateString(locale, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          : ''
        return {
          title: tTicker(titleKey),
          body: tTicker(bodyKey, { date }),
        }
      }
    }
    // 2. Otherwise → custom announcement: use locale-specific DB text if available
    const title =
      (locale === 'fr' && a.title_fr) ||
      (locale === 'es' && a.title_es) ||
      a.title
    const body =
      (locale === 'fr' && a.body_fr) ||
      (locale === 'es' && a.body_es) ||
      a.body
    return { title, body }
  }

  return (
    <div className="flex flex-col gap-2 mb-4">
      {visible.map(a => {
        const { title, body } = renderText(a)
        return (
          <div
            key={a.id}
            className="rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 flex items-start gap-3"
          >
            <Megaphone size={16} className="text-brand-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-ink flex items-center gap-2 flex-wrap">
                {title}
                {a.organization_id === null && !a.sys && (
                  <span className="text-[10px] font-medium text-white bg-brand-500 px-1.5 py-0.5 rounded">
                    {t('platformWide')}
                  </span>
                )}
              </p>
              <p className="text-sm text-ink-muted mt-0.5">{body}</p>
            </div>
            <button
              onClick={() => dismiss(a.id)}
              className="text-ink-faint hover:text-ink shrink-0"
              aria-label={t('dismiss')}
            >
              <X size={15} />
            </button>
          </div>
        )
      })}
    </div>
  )
}