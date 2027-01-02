'use client'

import { useTranslations } from 'next-intl'

export default function DirectoryCard({ c }: { c: any }) {
  const t = useTranslations('hr')
  const initials = String(c.name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p: string) => p[0]).join('').toUpperCase()
  const appts: any[] = c.appointments ?? []
  return (
    <div className="card p-4 flex gap-3">
      {c.has_photo ? (
        <img src={`/api/directory/photo/${c.listing_id}`} alt="" loading="lazy" width={56} height={56} className="w-14 h-14 rounded-full object-cover shrink-0" />
      ) : (
        <div className="w-14 h-14 rounded-full bg-surface-100 text-ink-muted flex items-center justify-center text-sm font-semibold shrink-0">{initials}</div>
      )}
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-ink">
          {c.name}
          {c.on_leave ? <span className="ml-2 text-[10px] text-amber-700">{t('status.on_leave')}</span> : null}
        </p>
        {c.grade && <p className="text-ink-muted">{c.grade}</p>}
        {c.designation && <p className="text-ink-muted">{c.designation}</p>}
        {appts.map((a: any, i: number) => (
          <p key={i} className="text-ink">
            {a.nature === 'acting' ? `${t('myCareer.acting')} ` : ''}{a.type}{a.scope ? `, ${a.scope}` : ''}
          </p>
        ))}
        {(c.department || c.faculty || c.unit) && (
          <p className="text-xs text-ink-faint">{[c.department, c.faculty, c.unit].filter(Boolean).join(' · ')}</p>
        )}
        {c.email && <p className="text-xs text-ink-muted break-all">{c.email}</p>}
        {c.phone && <p className="text-xs text-ink-muted">{c.phone}</p>}
        {c.location && <p className="text-xs text-ink-muted">{c.location}</p>}
        {c.office_hours && <p className="text-xs text-ink-muted">{c.office_hours}</p>}
        {c.biography && <p className="text-xs text-ink-muted mt-1">{c.biography}</p>}
      </div>
    </div>
  )
}