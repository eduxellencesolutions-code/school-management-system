'use client'
// FILE: src/app/(dashboard)/settings/website/WebsiteBuilder.tsx
import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import type { SiteContent, SiteImage } from '@/lib/site/types'
import { siteMediaUrl } from '@/lib/site/types'
import { saveDraft, publishSite, unpublishSite, restoreVersion } from './actions'

type Version = { id: string; version_no: number; published_at: string }
interface Props {
  orgId: string
  initialContent: SiteContent
  templateKey: string
  isPublished: boolean
  versions: Version[]
  siteUrl: string | null
  orgLogoUrl: string | null
}
type Identity = NonNullable<SiteContent['identity']>

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp']
const PALETTES = [
  { id: 'royalBlue', primary: '#1d4ed8', secondary: '#0f172a' },
  { id: 'forestGreen', primary: '#15803d', secondary: '#052e16' },
  { id: 'maroon', primary: '#9f1239', secondary: '#4c0519' },
  { id: 'purple', primary: '#7e22ce', secondary: '#2e1065' },
  { id: 'orange', primary: '#c2410c', secondary: '#431407' },
  { id: 'teal', primary: '#0f766e', secondary: '#042f2e' },
]
const btn = 'rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50'
const btnPrimary = `${btn} bg-brand-600 text-white`
const btnGhost = `${btn} border border-slate-300 bg-white text-slate-700`

// crypto.randomUUID() only exists on HTTPS or localhost; getRandomValues works everywhere.
function newId(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('')
}

async function prepareImage(file: File, maxDim: number, mime: 'image/jpeg' | 'image/png'): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height))
  const w = Math.max(1, Math.round(bmp.width * scale))
  const h = Math.max(1, Math.round(bmp.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('PROCESS')
  if (mime === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h) }
  ctx.drawImage(bmp, 0, 0, w, h)
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('PROCESS'))), mime, 0.82))
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">{label}{children}</label>
}

function PhotoEditor(props: {
  items: SiteImage[]; max: number; busy: boolean; testId: string
  onAdd: (files: File[]) => void; onChange: (items: SiteImage[]) => void
}) {
  const t = useTranslations('website')
  const { items, max, busy, testId, onAdd, onChange } = props
  const move = (i: number, d: number) => {
    const a = [...items]; const j = i + d
    if (j < 0 || j >= a.length) return
    ;[a[i], a[j]] = [a[j], a[i]]
    onChange(a)
  }
  return (
    <div>
      <ul data-testid={`${testId}-list`} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {items.map((it, i) => (
          <li key={it.path} className="rounded-lg border border-slate-200 p-2">
            {siteMediaUrl(it.path) && <img src={siteMediaUrl(it.path)!} alt={it.caption || t('photos.alt')} className="h-32 w-full rounded object-cover" />}
            <input
              className="input mt-2 w-full" placeholder={t('photos.caption')} maxLength={200} value={it.caption ?? ''}
              onChange={e => onChange(items.map((x, k) => (k === i ? { ...x, caption: e.target.value } : x)))}
            />
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <button type="button" className={btnGhost} onClick={() => move(i, -1)} disabled={i === 0}>{t('photos.moveUp')}</button>
              <button type="button" className={btnGhost} onClick={() => move(i, 1)} disabled={i === items.length - 1}>{t('photos.moveDown')}</button>
              <button type="button" className={btnGhost} onClick={() => onChange(items.filter((_, k) => k !== i))}>{t('photos.remove')}</button>
            </div>
          </li>
        ))}
      </ul>
      {items.length < max && (
        <label className={`${btnGhost} mt-3 inline-block cursor-pointer`}>
          {busy ? t('photos.uploading') : t('photos.add')}
          <input
            data-testid={`${testId}-upload`} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={busy}
            onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) onAdd(f) }}
          />
        </label>
      )}
      <p className="mt-2 text-xs text-slate-500">{t('photos.limit', { max })}</p>
    </div>
  )
}

export default function WebsiteBuilder(props: Props) {
  const t = useTranslations('website')
  const { orgId, orgLogoUrl, versions, siteUrl, templateKey } = props
  const [content, setContent] = useState<SiteContent>(props.initialContent)
  const [dirty, setDirty] = useState(false)
  const [published, setPublished] = useState(props.isPublished)
  const [open, setOpen] = useState('identity')
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [previewKey, setPreviewKey] = useState(0)

  const id: Identity = content.identity ?? {}
  const heroImages = content.hero?.images ?? []
  const gallery = content.photos ?? []

  const patch = (fn: (c: SiteContent) => SiteContent) => { setContent(fn); setDirty(true) }
  const setIdentity = (p: Partial<Identity>) => patch(c => ({ ...c, identity: { ...c.identity, ...p } }))
  const setHero = (p: Partial<NonNullable<SiteContent['hero']>>) => patch(c => ({ ...c, hero: { ...c.hero, ...p } }))
  const setWelcome = (p: Partial<NonNullable<SiteContent['welcome']>>) => patch(c => ({ ...c, welcome: { ...c.welcome, ...p } }))
  const setQuote = (p: Partial<NonNullable<SiteContent['quotation']>>) => patch(c => ({ ...c, quotation: { ...c.quotation, ...p } }))
  const setSocial = (k: string, v: string) => setIdentity({ social: { ...id.social, [k]: v } })

  const steps = [
    { key: 'identity', done: !!id.name?.trim() && !!(id.logoPath || orgLogoUrl) },
    { key: 'photos', done: heroImages.length >= 3 },
    { key: 'welcome', done: (content.welcome?.body?.trim().length ?? 0) >= 20 },
    { key: 'quote', done: !!content.quotation?.text?.trim() },
    { key: 'look', done: !!id.colors?.primary },
    { key: 'contact', done: !!(id.phone || id.email || id.address) },
    { key: 'publish', done: published },
  ]
  const doneCount = steps.filter(s => s.done).length
  const pct = Math.round((doneCount / steps.length) * 100)
  const link = (href: string) => (chunks: React.ReactNode) => (
    <a className="text-brand-600 underline" href={href}>{chunks}</a>
  )

  async function uploadOne(file: File, kind: 'logo' | 'photo'): Promise<string | null> {
    if (!ALLOWED.includes(file.type)) { setMsg({ ok: false, text: t('msg.imageType') }); return null }
    if (file.size > 15 * 1024 * 1024) { setMsg({ ok: false, text: t('msg.imageBig') }); return null }
    try {
      const mime = kind === 'logo' ? 'image/png' : 'image/jpeg'
      const blob = await prepareImage(file, kind === 'logo' ? 600 : 1600, mime)
      if (blob.size > 5 * 1024 * 1024) throw new Error('STILL_BIG')
      const supabase = createClient()
      const path = `${orgId}/${newId()}.${mime === 'image/png' ? 'png' : 'jpg'}`
      const { error } = await supabase.storage.from('site-media').upload(path, blob, { contentType: mime, upsert: false, cacheControl: '31536000' })
      if (error) throw new Error('UPLOAD')
      const { data: u } = await supabase.auth.getUser()
      await supabase.from('school_site_media').insert({
        organization_id: orgId, storage_path: path, file_name: file.name.slice(0, 120), mime_type: mime,
        size_bytes: blob.size, album: kind === 'logo' ? 'identity' : 'homepage', created_by: u.user?.id ?? null,
      })
      return path
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      setMsg({ ok: false, text: code === 'PROCESS' ? t('msg.processFail') : code === 'STILL_BIG' ? t('msg.stillBig') : t('msg.uploadFailed') })
      return null
    }
  }

  async function addPictures(files: File[], target: 'hero' | 'gallery') {
    setBusy('upload'); setMsg(null)
    const added: SiteImage[] = []
    const room = target === 'hero' ? 6 - heroImages.length : 24 - gallery.length
    for (const f of files.slice(0, Math.max(0, room))) {
      const p = await uploadOne(f, 'photo')
      if (p) added.push({ path: p })
    }
    if (added.length) {
      if (target === 'hero') setHero({ images: [...heroImages, ...added] })
      else patch(c => ({ ...c, photos: [...(c.photos ?? []), ...added] }))
    }
    setBusy(null)
  }

  async function addLogo(files: File[]) {
    setBusy('upload'); setMsg(null)
    const p = await uploadOne(files[0], 'logo')
    if (p) setIdentity({ logoPath: p })
    setBusy(null)
  }

  async function save(): Promise<boolean> {
    setBusy('save'); setMsg(null)
    const r = await saveDraft(templateKey, content)
    setBusy(null)
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return false }
    setDirty(false); setPreviewKey(k => k + 1); setMsg({ ok: true, text: t('msg.saved') })
    return true
  }

  async function publish() {
    if (!(await save())) return
    setBusy('publish')
    const r = await publishSite()
    setBusy(null)
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return }
    setPublished(true); setMsg({ ok: true, text: t('msg.published') })
  }

  async function unpublish() {
    if (!window.confirm(t('msg.confirmUnpublish'))) return
    setBusy('unpublish')
    const r = await unpublishSite()
    setBusy(null)
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return }
    setPublished(false); setMsg({ ok: true, text: t('msg.offline') })
  }

  async function restore(v: Version) {
    if (!window.confirm(t('msg.confirmRestore', { n: v.version_no }))) return
    setBusy('restore')
    const r = await restoreVersion(v.id)
    setBusy(null)
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return }
    window.location.reload()
  }

  const logoSrc = id.logoPath ? siteMediaUrl(id.logoPath) : orgLogoUrl

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-slate-600">{t('subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${published ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-700'}`}>
            {published ? t('published') : t('notPublished')}{dirty ? ` · ${t('unsavedSuffix')}` : ''}
          </span>
          <button type="button" className={btnGhost} onClick={save} disabled={!!busy}>{busy === 'save' ? t('saving') : t('saveDraft')}</button>
          <button type="button" className={btnPrimary} onClick={publish} disabled={!!busy}>{busy === 'publish' ? t('publishing') : t('publish')}</button>
          {published && <button type="button" className={btnGhost} onClick={unpublish} disabled={!!busy}>{t('unpublish')}</button>}
        </div>
      </div>

      <div className="mb-4">
        <div className="flex items-center justify-between text-xs text-slate-600"><span>{t('progress')}</span><span>{t('stepsDone', { done: doneCount, total: steps.length })}</span></div>
        <div className="mt-1 h-2 rounded bg-slate-200"><div className="h-2 rounded bg-brand-600" style={{ width: `${pct}%` }} /></div>
      </div>

      {msg && (
        <div role="status" className={`mb-4 rounded-lg border px-4 py-3 text-sm ${msg.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{msg.text}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          {steps.map((s, n) => (
            <div key={s.key} className="card">
              <button type="button" className="flex w-full items-center justify-between gap-3 p-4 text-left" onClick={() => setOpen(open === s.key ? '' : s.key)}>
                <span className="flex items-center gap-3">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${s.done ? 'bg-green-600 text-white' : 'bg-slate-200 text-slate-700'}`}>{s.done ? '✓' : n + 1}</span>
                  <span className="font-semibold">{t(`steps.${s.key}`)}</span>
                </span>
                <span className="text-slate-400">{open === s.key ? '−' : '+'}</span>
              </button>

              {open === s.key && s.key === 'identity' && (
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <Field label={t('identity.name')}><input className="input" maxLength={120} value={id.name ?? ''} onChange={e => setIdentity({ name: e.target.value })} /></Field>
                  <Field label={t('identity.motto')}><input className="input" maxLength={160} value={id.motto ?? ''} onChange={e => setIdentity({ motto: e.target.value })} /></Field>
                  <div>
                    <p className="text-sm font-medium text-slate-700">{t('identity.logo')}</p>
                    {logoSrc && <img src={logoSrc} alt={t('identity.logoAlt')} className="mt-2 h-16 w-16 rounded object-contain" />}
                    <label className={`${btnGhost} mt-2 inline-block cursor-pointer`}>
                      {busy === 'upload' ? t('photos.uploading') : logoSrc ? t('identity.replace') : t('identity.upload')}
                      <input data-testid="logo-upload" type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={!!busy}
                        onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) addLogo(f) }} />
                    </label>
                  </div>
                </div>
              )}

              {open === s.key && s.key === 'photos' && (
                <div className="flex flex-col gap-4 px-4 pb-4">
                  <p className="text-sm text-slate-600">{t('photos.intro')}</p>
                  <PhotoEditor testId="hero" items={heroImages} max={6} busy={busy === 'upload'}
                    onAdd={f => addPictures(f, 'hero')} onChange={items => setHero({ images: items })} />
                  <Field label={t('photos.headline')}><input className="input" maxLength={140} value={content.hero?.headline ?? ''} placeholder={id.name ?? ''} onChange={e => setHero({ headline: e.target.value })} /></Field>
                  <Field label={t('photos.subheadline')}><input className="input" maxLength={300} value={content.hero?.subheadline ?? ''} onChange={e => setHero({ subheadline: e.target.value })} /></Field>
                  <div>
                    <p className="text-sm font-semibold">{t('photos.gallery')}</p>
                    <div className="mt-2">
                      <PhotoEditor testId="gallery" items={gallery} max={24} busy={busy === 'upload'}
                        onAdd={f => addPictures(f, 'gallery')} onChange={items => patch(c => ({ ...c, photos: items }))} />
                    </div>
                  </div>
                </div>
              )}

              {open === s.key && s.key === 'welcome' && (
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <Field label={t('welcome.title')}><input className="input" maxLength={140} value={content.welcome?.title ?? ''} placeholder={t('welcome.titlePh', { name: id.name || t('welcome.school') })} onChange={e => setWelcome({ title: e.target.value })} /></Field>
                  <Field label={t('welcome.body')}><textarea className="input min-h-[140px]" maxLength={5000} value={content.welcome?.body ?? ''} onChange={e => setWelcome({ body: e.target.value })} /></Field>
                  <Field label={t('welcome.author')}><input className="input" maxLength={120} value={content.welcome?.author ?? ''} onChange={e => setWelcome({ author: e.target.value })} /></Field>
                  <Field label={t('welcome.role')}><input className="input" maxLength={120} placeholder={t('welcome.rolePh')} value={content.welcome?.role ?? ''} onChange={e => setWelcome({ role: e.target.value })} /></Field>
                </div>
              )}

              {open === s.key && s.key === 'quote' && (
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <Field label={t('quote.text')}><textarea className="input min-h-[90px]" maxLength={600} value={content.quotation?.text ?? ''} onChange={e => setQuote({ text: e.target.value })} /></Field>
                  <Field label={t('quote.author')}><input className="input" maxLength={120} value={content.quotation?.author ?? ''} onChange={e => setQuote({ author: e.target.value })} /></Field>
                  <Field label={t('quote.role')}><input className="input" maxLength={120} value={content.quotation?.role ?? ''} onChange={e => setQuote({ role: e.target.value })} /></Field>
                </div>
              )}

              {open === s.key && s.key === 'look' && (
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <p className="text-sm text-slate-600">{t('look.template')}</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {PALETTES.map(p => (
                      <button key={p.id} type="button" onClick={() => setIdentity({ colors: { primary: p.primary, secondary: p.secondary } })}
                        className={`flex items-center gap-2 rounded-lg border p-2 text-left text-sm ${id.colors?.primary === p.primary ? 'border-brand-600 ring-2 ring-brand-600' : 'border-slate-200'}`}>
                        <span className="h-6 w-6 rounded" style={{ background: p.primary }} /><span className="h-6 w-6 rounded" style={{ background: p.secondary }} />{t(`look.palette.${p.id}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {open === s.key && s.key === 'contact' && (
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <Field label={t('contact.address')}><input className="input" maxLength={300} value={id.address ?? ''} onChange={e => setIdentity({ address: e.target.value })} /></Field>
                  <Field label={t('contact.phone')}><input className="input" maxLength={40} value={id.phone ?? ''} onChange={e => setIdentity({ phone: e.target.value })} /></Field>
                  <Field label={t('contact.email')}><input className="input" type="email" maxLength={160} value={id.email ?? ''} onChange={e => setIdentity({ email: e.target.value })} /></Field>
                  {(['facebook', 'instagram', 'youtube', 'whatsapp'] as const).map(k => (
                    <Field key={k} label={t('contact.link', { network: `${k[0].toUpperCase()}${k.slice(1)}` })}>
                      <input className="input" maxLength={300} value={id.social?.[k] ?? ''} onChange={e => setSocial(k, e.target.value)} />
                    </Field>
                  ))}
                </div>
              )}

              {open === s.key && s.key === 'publish' && (
                <div className="flex flex-col gap-3 px-4 pb-4 text-sm">
                  <p>{published ? t('publishStep.live') : t('publishStep.notLive')}</p>
                  {published && siteUrl && <p>{t('publishStep.visit')} <a className="text-brand-600 underline" href={siteUrl} target="_blank" rel="noopener noreferrer">{siteUrl}</a></p>}
                  {published && !siteUrl && <p>{t.rich('publishStep.addDomain', { a: link('/settings/domains') })}</p>}
                  <p className="text-slate-600">{t.rich('publishStep.whiteLabel', { a: link('/settings/billing/addons') })}</p>
                  {versions.length > 0 && (
                    <div>
                      <p className="font-semibold">{t('publishStep.versions')}</p>
                      <ul className="mt-2 flex flex-col gap-2">
                        {versions.map(v => (
                          <li key={v.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                            <span>{t('publishStep.version', { n: v.version_no, date: new Date(v.published_at).toLocaleDateString() })}</span>
                            <button type="button" className={btnGhost} onClick={() => restore(v)} disabled={!!busy}>{t('publishStep.restore')}</button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="lg:sticky lg:top-4 lg:self-start">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold">{t('preview.title')}</p>
            <div className="flex gap-2">
              <button type="button" className={`${btnGhost} ${device === 'desktop' ? 'ring-2 ring-brand-600' : ''}`} onClick={() => setDevice('desktop')}>{t('preview.computer')}</button>
              <button type="button" className={`${btnGhost} ${device === 'mobile' ? 'ring-2 ring-brand-600' : ''}`} onClick={() => setDevice('mobile')}>{t('preview.phone')}</button>
            </div>
          </div>
          <div className="flex justify-center rounded-lg bg-slate-100 p-2">
            <iframe key={previewKey} src="/site/preview" title={t('preview.frame')} className="h-[70vh] rounded border bg-white"
              style={{ width: device === 'mobile' ? 390 : '100%' }} />
          </div>
          {dirty && <p className="mt-2 text-xs text-amber-700">{t('preview.unsaved')}</p>}
        </div>
      </div>
    </div>
  )
}
