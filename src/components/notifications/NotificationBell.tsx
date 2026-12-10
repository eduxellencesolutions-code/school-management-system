'use client'

import { useState, useEffect, useRef } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import { Bell, BellOff, Check, X } from 'lucide-react'
import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { enUS, fr, es } from 'date-fns/locale'
import toast from 'react-hot-toast'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

interface Notification {
  id: string
  type: string
  report_id: string
  title: string
  body: string
  is_read: boolean
  created_at: string
  metadata?: {
    link?: string
    category?: string
    i18n?: { key: string; params?: Record<string, string | number | Date> }
  }
}

const DATE_LOCALES = { en: enUS, fr, es } as const

export default function NotificationBell() {
  const t = useTranslations()
  const tb = useTranslations('bell')
  const locale = useLocale()
  const dateLocale = DATE_LOCALES[locale as keyof typeof DATE_LOCALES] ?? enUS
  const supabase = createClient()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetchNotifications()

    const channel = supabase
      .channel('notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          const newNotif = payload.new as Notification
          setNotifications((prev) => [newNotif, ...prev])
          setUnreadCount((prev) => prev + 1)
        }
      )
      .subscribe()

    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)

    return () => {
      channel.unsubscribe()
      document.removeEventListener('mousedown', handleClickOutside)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function fetchNotifications() {
    setLoading(true)
    try {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) return

      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50)

      if (error) throw error

      setNotifications(data || [])
      setUnreadCount(data?.filter((n: Notification) => !n.is_read).length || 0)
    } catch (error) {
      console.error('Error fetching notifications:', error)
    } finally {
      setLoading(false)
    }
  }

  async function markAsRead(notificationId: string) {
    try {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) return

      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', notificationId)
        .eq('user_id', user.id)

      if (error) throw error

      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      )
      setUnreadCount((prev) => Math.max(0, prev - 1))
    } catch (error) {
      console.error('Error marking as read:', error)
      toast.error(tb('markFail'))
    }
  }

  async function markAllAsRead() {
    try {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) return

      const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id)
      if (unreadIds.length === 0) return

      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .in('id', unreadIds)
        .eq('user_id', user.id)

      if (error) throw error

      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
      setUnreadCount(0)
      toast.success(tb('allMarked'))
    } catch (error) {
      console.error('Error marking all as read:', error)
      toast.error(tb('markAllFail'))
    }
  }

  function getNotificationIcon(type: string) {
    switch (type) {
      case 'report_submitted':
        return '\uD83D\uDCCB'
      case 'report_approved':
        return '\u2705'
      default:
        return '\uD83D\uDCCC'
    }
  }

  function getNotificationLink(notification: Notification) {
    const link = notification.metadata?.link
    return link || '/dashboard'
  }

  // Older notifications were stored as plain English. Recognise the known templates
  // and rebuild them from the translation files.
  function legacyI18n(n: Notification): { key: string; params: Record<string, string> } | null {
    let m = n.body.match(/^(.+) report was submitted for your approval by (.+)$/)
    if (m) return { key: 'notifications.reportSubmitted', params: { className: m[1], submitterName: m[2] } }
    m = n.body.match(/^(.+) report was approved by (.+) and is ready to lock$/)
    if (m) return { key: 'notifications.reportApproved', params: { className: m[1], approverName: m[2] } }
    m = n.body.match(/^You have been assigned the role of (.+)\.$/)
    if (m) return { key: 'notifications.roleAssigned', params: { roleName: m[1] } }
    return null
  }

  // Translate via metadata.i18n (or the legacy parser); fall back to the stored text.
  function notificationText(notification: Notification, field: 'title' | 'body') {
    const i18n = notification.metadata?.i18n ?? legacyI18n(notification)
    if (i18n?.key) {
      const key = `${i18n.key}.${field}`
      if (t.has(key)) return t(key, i18n.params)
    }
    return notification[field]
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-label={tb('title')}
        className="relative p-2 rounded-lg hover:bg-surface-100 transition-colors"
      >
        {unreadCount > 0 ? (
          <Bell size={20} className="text-brand-500" />
        ) : (
          <BellOff size={20} className="text-ink-muted" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 md:w-96 max-h-[400px] bg-white rounded-lg shadow-lg border border-surface-200 overflow-hidden z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-surface-200 bg-surface-50">
            <span className="text-sm font-semibold text-ink">{tb('title')}</span>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="text-xs text-brand-500 hover:underline flex items-center gap-1"
              >
                <Check size={12} /> {tb('markAllRead')}
              </button>
            )}
          </div>

          <div className="overflow-y-auto max-h-[320px]">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-2 border-brand-500 border-t-transparent" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <BellOff size={32} className="text-surface-200 mb-2" />
                <p className="text-sm text-ink-muted">{tb('none')}</p>
              </div>
            ) : (
              notifications.map((notification) => (
                <Link
                  key={notification.id}
                  href={getNotificationLink(notification)}
                  onClick={() => {
                    if (!notification.is_read) markAsRead(notification.id)
                    setIsOpen(false)
                  }}
                  className={`block px-4 py-3 border-b border-surface-100 hover:bg-surface-50 transition-colors ${
                    !notification.is_read ? 'bg-brand-50/30' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="text-lg shrink-0 mt-0.5">
                      {getNotificationIcon(notification.type)}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-semibold ${!notification.is_read ? 'text-ink' : 'text-ink-muted'}`}>
                        {notificationText(notification, 'title')}
                      </p>
                      <p className={`text-xs ${!notification.is_read ? 'text-ink-muted' : 'text-ink-faint'}`}>
                        {notificationText(notification, 'body')}
                      </p>
                      <p className="text-xs text-ink-faint mt-0.5">
                        {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: dateLocale })}
                      </p>
                    </div>
                    {!notification.is_read && (
                      <button
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          markAsRead(notification.id)
                        }}
                        className="shrink-0 p-1 rounded hover:bg-surface-200"
                      >
                        <X size={12} className="text-ink-faint" />
                      </button>
                    )}
                  </div>
                </Link>
              ))
            )}
          </div>

          {notifications.length > 0 && (
            <div className="px-4 py-2 border-t border-surface-200 bg-surface-50 text-center">
              <Link
                href="/notifications"
                className="text-xs text-brand-500 hover:underline"
                onClick={() => setIsOpen(false)}
              >
                {tb('viewAll')}
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
