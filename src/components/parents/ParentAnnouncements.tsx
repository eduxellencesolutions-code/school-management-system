'use client'

import { useState, useEffect } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Loader2, Megaphone } from 'lucide-react'

interface Announcement {
  id: string
  title: string
  body: string
  title_fr?: string | null
  body_fr?: string | null
  title_es?: string | null
  body_es?: string | null
  created_at: string
  expires_at: string | null // ✅ NEW
  audience: string // ✅ NEW
  organization_id: string | null // ✅ NEW
}

export default function ParentAnnouncements() {
  const t = useTranslations('parentAnn')
  const locale = useLocale()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/parents/announcements')
      .then((r) => r.json())
      .then((data) => setAnnouncements(data.announcements ?? []))
      .finally(() => setLoading(false))
  }, [])

  const pick = (a: Announcement, f: 'title' | 'body') =>
    (locale === 'fr' && (a as any)[`${f}_fr`]) || (locale === 'es' && (a as any)[`${f}_es`]) || a[f]
  const dateLocale = locale === 'en' ? 'en-NG' : locale

  if (loading) {
    return (
      <div className="p-4 text-center text-xs text-ink-muted flex items-center justify-center gap-2">
        <Loader2 size={14} className="animate-spin" /> {t('loading')}
      </div>
    )
  }

  if (announcements.length === 0) return null

  // ✅ Check if there are any platform-wide announcements
  const hasPlatformWide = announcements.some(a => a.organization_id === null)

  return (
    <div className="card p-5 mb-4">
      <div className="flex items-center gap-2 mb-3">
        <Megaphone size={15} className="text-brand-500" />
        <h2 className="font-semibold text-sm text-ink">
          {hasPlatformWide ? t('title') : t('school')}
        </h2>
      </div>
      <div className="flex flex-col gap-3">
        {announcements.map((a) => (
          <div key={a.id} className="border-l-2 border-brand-200 pl-3">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-medium text-ink">{pick(a, 'title')}</p>
              {/* ✅ NEW: Platform-wide badge */}
              {a.organization_id === null && (
                <span className="text-[10px] font-medium text-white bg-brand-500 px-1.5 py-0.5 rounded">
                  {t('platform')}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted mt-0.5">{pick(a, 'body')}</p>
            <p className="text-[10px] text-ink-faint mt-1">
              {new Date(a.created_at).toLocaleDateString(dateLocale)}
              {a.expires_at && ` · ${t('expires', { date: new Date(a.expires_at).toLocaleDateString(dateLocale) })}`}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
