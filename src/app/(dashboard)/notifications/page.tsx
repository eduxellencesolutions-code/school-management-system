import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { enUS, fr, es } from 'date-fns/locale'
import { getTranslations, getLocale } from 'next-intl/server'
import { BellOff } from 'lucide-react'
import MarkAsReadButton from '@/components/notifications/MarkAsReadButton'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

const DATE_LOCALES = { en: enUS, fr, es } as const

type Row = {
  id: string
  type: string
  report_id: string | null
  title: string
  body: string
  is_read: boolean
  created_at: string
  metadata?: {
    link?: string
    i18n?: { key: string; params?: Record<string, string | number> }
  } | null
}

// Older rows were stored as plain English; rebuild their keys from the text.
function legacyI18n(n: Row): { key: string; params: Record<string, string> } | null {
  let m = n.body.match(/^(.+) report was submitted for your approval by (.+)$/)
  if (m) return { key: 'notifications.reportSubmitted', params: { className: m[1], submitterName: m[2] } }
  m = n.body.match(/^(.+) report was approved by (.+) and is ready to lock$/)
  if (m) return { key: 'notifications.reportApproved', params: { className: m[1], approverName: m[2] } }
  m = n.body.match(/^You have been assigned the role of (.+)\.$/)
  if (m) return { key: 'notifications.roleAssigned', params: { roleName: m[1] } }
  return null
}

export default async function NotificationsPage() {
  const t = await getTranslations()
  const tp = await getTranslations('notifPage')
  const locale = await getLocale()
  const dateLocale = DATE_LOCALES[locale as keyof typeof DATE_LOCALES] ?? enUS

  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const notifications = (data ?? []) as Row[]
  const unreadCount = notifications.filter((n) => !n.is_read).length

  function text(n: Row, field: 'title' | 'body') {
    const i18n = n.metadata?.i18n ?? legacyI18n(n)
    if (i18n?.key) {
      const key = `${i18n.key}.${field}`
      if (t.has(key)) return t(key, i18n.params as any)
    }
    return n[field]
  }

  function link(n: Row) {
    return n.metadata?.link ?? (n.report_id ? `/reports/${n.report_id}` : '/dashboard')
  }

  return (
    <div className="flex flex-col gap-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">{tp('title')}</h1>
          <p className="page-subtitle">
            {unreadCount > 0 ? tp('unread', { count: unreadCount }) : tp('caughtUp')}
          </p>
        </div>
        {unreadCount > 0 && <MarkAsReadButton />}
      </div>

      {notifications.length === 0 ? (
        <div className="card py-16 flex flex-col items-center text-center">
          <BellOff size={48} className="text-surface-200 mb-4" />
          <h3 className="font-semibold text-ink mb-1">{tp('none')}</h3>
          <p className="text-sm text-ink-muted">{tp('noneBody')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {notifications.map((n) => (
            <Link
              key={n.id}
              href={link(n)}
              className={`card p-4 hover:shadow-md transition-shadow ${
                !n.is_read ? 'border-brand-300 bg-brand-50/30' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="text-2xl shrink-0">
                  {n.type === 'report_submitted' ? '\uD83D\uDCCB' : '\u2705'}
                </span>
                <div className="flex-1">
                  <p className={`text-sm font-semibold ${!n.is_read ? 'text-ink' : 'text-ink-muted'}`}>
                    {text(n, 'title')}
                  </p>
                  <p className={`text-sm ${!n.is_read ? 'text-ink' : 'text-ink-muted'}`}>
                    {text(n, 'body')}
                  </p>
                  <p className="text-xs text-ink-faint mt-1">
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: dateLocale })}
                  </p>
                </div>
                {!n.is_read && (
                  <span className="w-2 h-2 rounded-full bg-brand-500 shrink-0 mt-2" />
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}