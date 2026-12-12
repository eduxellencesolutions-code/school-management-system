'use client'

import { useState, useEffect } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Loader2, Plus, Trash2, Megaphone } from 'lucide-react'

interface Announcement {
  id: string
  title: string
  body: string
  audience: string
  expires_at: string | null
  created_at: string
}

export default function PlatformAnnouncementsManager() {
  const t = useTranslations('annMgr')
  const locale = useLocale()
  const dateLocale = locale === 'en' ? 'en-NG' : locale
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [titleFr, setTitleFr] = useState('')
  const [messageFr, setMessageFr] = useState('')
  const [titleEs, setTitleEs] = useState('')
  const [messageEs, setMessageEs] = useState('')
  const [audience, setAudience] = useState('all')
  const [expiresAt, setExpiresAt] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    const res = await fetch('/api/platform-announcements')
    const data = await res.json()
    if (data.error) { console.error(data.error); setError(t('errLoad')) }
    else setAnnouncements(data.announcements ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    if (!title || !message) return
    setSubmitting(true)
    setError(null)
    const res = await fetch('/api/platform-announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title, message, audience, expiresAt: expiresAt || null,
        titleFr: titleFr || null, messageFr: messageFr || null,
        titleEs: titleEs || null, messageEs: messageEs || null,
      }),
    })
    const data = await res.json()
    setSubmitting(false)
    if (data.success) {
      setTitle(''); setMessage(''); setTitleFr(''); setMessageFr(''); setTitleEs(''); setMessageEs('')
      setAudience('all'); setExpiresAt(''); setShowForm(false)
      load()
    } else {
      if (data.error) console.error(data.error)
      setError(t('errPost'))
    }
  }

  async function remove(id: string) {
    if (!confirm(t('deleteConfirm'))) return
    setDeletingId(id)
    const res = await fetch(`/api/platform-announcements/${id}`, { method: 'DELETE' })
    const data = await res.json()
    setDeletingId(null)
    if (data.success) load()
    else { if (data.error) console.error(data.error); setError(t('errDelete')) }
  }

  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>

  return (
    <div className="flex flex-col gap-4">
      {error && <div className="card p-4 text-sm text-red-600 bg-red-50">{error}</div>}

      <button onClick={() => setShowForm(!showForm)} className="btn-primary btn-sm btn w-fit flex items-center gap-1.5">
        <Plus size={14} /> {t('new')}
      </button>

      {showForm && (
        <div className="card p-5 flex flex-col gap-3 max-w-lg">
          <input type="text" placeholder={t('title')} value={title} onChange={e => setTitle(e.target.value)} className="border rounded px-3 py-2 text-sm" />
          <textarea placeholder={t('message')} value={message} onChange={e => setMessage(e.target.value)} rows={4} className="border rounded px-3 py-2 text-sm" />

          <details className="border rounded p-3">
            <summary className="text-xs font-medium text-ink-muted cursor-pointer">{t('translations')}</summary>
            <div className="flex flex-col gap-2 mt-3">
              <p className="text-xs font-semibold text-ink">{t('fr')}</p>
              <input type="text" placeholder={t('title')} value={titleFr} onChange={e => setTitleFr(e.target.value)} className="border rounded px-3 py-2 text-sm" />
              <textarea placeholder={t('message')} value={messageFr} onChange={e => setMessageFr(e.target.value)} rows={3} className="border rounded px-3 py-2 text-sm" />
              <p className="text-xs font-semibold text-ink mt-2">{t('es')}</p>
              <input type="text" placeholder={t('title')} value={titleEs} onChange={e => setTitleEs(e.target.value)} className="border rounded px-3 py-2 text-sm" />
              <textarea placeholder={t('message')} value={messageEs} onChange={e => setMessageEs(e.target.value)} rows={3} className="border rounded px-3 py-2 text-sm" />
            </div>
          </details>

          <div className="flex gap-3">
            <select value={audience} onChange={e => setAudience(e.target.value)} className="border rounded px-3 py-2 text-sm flex-1">
              <option value="all">{t('all')}</option>
              <option value="subscribers">{t('subscribers')}</option>
              <option value="representatives">{t('representatives')}</option>
              <option value="platform_staff">{t('platform_staff')}</option>
              <option value="parents">{t('parents')}</option>
            </select>
            <input type="date" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} className="border rounded px-3 py-2 text-sm flex-1" title={t('expiresTitle')} />
          </div>
          <button onClick={submit} disabled={submitting} className="btn-primary btn-sm btn w-fit disabled:opacity-50">
            {submitting ? t('posting') : t('post')}
          </button>
        </div>
      )}

      <div className="card divide-y divide-surface-100">
        {announcements.length === 0 ? (
          <p className="p-6 text-sm text-ink-muted text-center">{t('none')}</p>
        ) : announcements.map(a => (
          <div key={a.id} className="p-4 flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <Megaphone size={14} className="text-brand-500" />
                <p className="text-sm font-medium text-ink">{a.title}</p>
              </div>
              <p className="text-sm text-ink-muted whitespace-pre-wrap">{a.body}</p>
              <p className="text-xs text-ink-faint mt-1.5">
                {t('audience')}: {t.has(a.audience) ? t(a.audience) : a.audience} {'\u00B7'} {t('posted', { date: new Date(a.created_at).toLocaleDateString(dateLocale) })}
                {a.expires_at ? ` \u00B7 ${t('expires', { date: new Date(a.expires_at).toLocaleDateString(dateLocale) })}` : ''}
              </p>
            </div>
            <button
              onClick={() => remove(a.id)}
              disabled={deletingId === a.id}
              className="btn-sm btn bg-red-100 text-red-700 hover:bg-red-200 flex items-center gap-1 disabled:opacity-50 shrink-0"
            >
              <Trash2 size={13} /> {deletingId === a.id ? '...' : t('delete')}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}