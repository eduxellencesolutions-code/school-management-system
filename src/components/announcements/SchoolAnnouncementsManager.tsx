'use client'

import { useState, useEffect } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { Loader2, Plus, Trash2 } from 'lucide-react'

interface Announcement {
  id: string
  title: string
  body: string
  audience: string
  created_at: string
  expires_at: string | null
}

export default function SchoolAnnouncementsManager({ organizationId }: { organizationId: string }) {
  const t = useTranslations('schoolAnn')
  const locale = useLocale()
  const dateLocale = locale === 'en' ? 'en-NG' : locale
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [titleFr, setTitleFr] = useState('')
  const [bodyFr, setBodyFr] = useState('')
  const [titleEs, setTitleEs] = useState('')
  const [bodyEs, setBodyEs] = useState('')
  const [audience, setAudience] = useState('all')
  const [expiresAt, setExpiresAt] = useState('')
  const [saving, setSaving] = useState(false)

  async function load() {
    setLoading(true)
    const res = await fetch(`/api/admin/announcements?orgId=${organizationId}`)
    const data = await res.json()
    if (data.error) { console.error(data.error); setError(t('errLoad')) }
    else setAnnouncements(data.announcements ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [organizationId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function create() {
    if (!title || !content) return
    setSaving(true)
    setError(null)

    const res = await fetch('/api/admin/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title, body: content, audience, expiresAt: expiresAt || null, isPlatformWide: false,
        titleFr: titleFr || null, bodyFr: bodyFr || null, titleEs: titleEs || null, bodyEs: bodyEs || null,
      }),
    })
    const data = await res.json()
    if (data.success) {
      setTitle(''); setContent(''); setTitleFr(''); setBodyFr(''); setTitleEs(''); setBodyEs('')
      setExpiresAt(''); setShowForm(false)
      load()
    } else {
      if (data.error) console.error(data.error)
      setError(t('errPost'))
    }
    setSaving(false)
  }

  async function remove(id: string) {
    if (!confirm(t('confirmDelete'))) return
    const res = await fetch(`/api/admin/announcements/${id}`, { method: 'DELETE' })
    const data = await res.json()
    if (data.success) load()
    else { if (data.error) console.error(data.error); setError(t('errDelete')) }
  }

  const audLabel = (a: string) => (t.has(a) ? t(a) : a)

  return (
    <div className="flex flex-col gap-4">
      <button onClick={() => setShowForm(!showForm)} className="btn-primary btn-sm btn flex items-center gap-1.5 w-fit">
        <Plus size={14} /> {t('new')}
      </button>

      {error && <div className="card p-4 text-sm text-red-600 bg-red-50 border-red-100">{error}</div>}

      {showForm && (
        <div className="card p-5 flex flex-col gap-3 max-w-lg">
          <input type="text" placeholder={t('title')} value={title} onChange={(e) => setTitle(e.target.value)}
            className="border border-surface-200 rounded px-3 py-2 text-sm" />
          <textarea placeholder={t('message')} value={content} rows={4} onChange={(e) => setContent(e.target.value)}
            className="border border-surface-200 rounded px-3 py-2 text-sm resize-none" />

          <details className="border border-surface-200 rounded p-3">
            <summary className="text-xs font-medium text-ink-muted cursor-pointer">{t('translations')}</summary>
            <div className="flex flex-col gap-2 mt-3">
              <p className="text-xs font-semibold text-ink">{t('fr')}</p>
              <input type="text" placeholder={t('title')} value={titleFr} onChange={(e) => setTitleFr(e.target.value)}
                className="border border-surface-200 rounded px-3 py-2 text-sm" />
              <textarea placeholder={t('message')} value={bodyFr} rows={3} onChange={(e) => setBodyFr(e.target.value)}
                className="border border-surface-200 rounded px-3 py-2 text-sm resize-none" />
              <p className="text-xs font-semibold text-ink mt-2">{t('es')}</p>
              <input type="text" placeholder={t('title')} value={titleEs} onChange={(e) => setTitleEs(e.target.value)}
                className="border border-surface-200 rounded px-3 py-2 text-sm" />
              <textarea placeholder={t('message')} value={bodyEs} rows={3} onChange={(e) => setBodyEs(e.target.value)}
                className="border border-surface-200 rounded px-3 py-2 text-sm resize-none" />
            </div>
          </details>

          <div className="flex gap-3">
            <select value={audience} onChange={(e) => setAudience(e.target.value)}
              className="border border-surface-200 rounded px-3 py-2 text-sm">
              <option value="all">{t('all')}</option>
              <option value="parents">{t('parents')}</option>
              <option value="staff">{t('staff')}</option>
            </select>
            <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)}
              className="border border-surface-200 rounded px-3 py-2 text-sm" title={t('expiresPh')} />
          </div>
          <button onClick={create} disabled={saving} className="btn-primary btn-sm btn w-fit">
            {saving ? t('posting') : t('post')}
          </button>
        </div>
      )}

      <div className="card">
        {loading ? (
          <div className="p-8 text-center text-sm text-ink-muted flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin" /> {t('loading')}
          </div>
        ) : announcements.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted">{t('none')}</div>
        ) : (
          <div className="divide-y divide-surface-100">
            {announcements.map((a) => (
              <div key={a.id} className="px-5 py-3 flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{a.title}</p>
                  <p className="text-xs text-ink-muted mt-1">{a.body}</p>
                  <p className="text-[10px] text-ink-faint mt-1">
                    {audLabel(a.audience)} {'\u00B7'} {new Date(a.created_at).toLocaleDateString(dateLocale)}
                    {a.expires_at && ` \u00B7 ${t('expires', { date: new Date(a.expires_at).toLocaleDateString(dateLocale) })}`}
                  </p>
                </div>
                <button onClick={() => remove(a.id)} className="text-ink-faint hover:text-red-600"><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}