'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { createClient } from '@/lib/supabase/client'
import { TeamSections } from '@/components/site/TeamCards'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>
const SUGGESTED = ['Proprietor', 'Proprietress', 'Founder', 'Board Chairman', 'Board Member', 'Head Teacher', 'Principal', 'Vice Principal', 'Deputy Head Teacher', 'School Administrator', 'Director of Studies', 'Academic Coordinator', 'School Secretary',
  'Nursery Teacher', 'Primary Teacher', 'Subject Teacher', 'Class Teacher', 'Head of Department', 'Special Education Teacher', 'Examination Officer', 'Guidance and Counselling Officer', 'Librarian', 'Bursar', 'Accountant', 'ICT Officer',
  'Laboratory Technician', 'School Nurse', 'Counsellor', 'Sports Coordinator', 'Career Officer', 'Security Personnel', 'Transport Manager', 'Driver', 'Cleaner', 'Maintenance Personnel', 'Catering Staff']
const BLANK = { id: '', display_name: '', designation: '', summary: '', qualifications: '', years_experience: '', biography: '', category_id: '', unit_id: '', user_id: '', email: '', work_phone: '', extension: '', whatsapp: '',
  office_location: '', office_hours: '', email_visibility: 'private', phone_visibility: 'private', whatsapp_visibility: 'private', office_visibility: 'private', visibility: 'staff', also: '' }
type Form = typeof BLANK
const VIS_KEYS = ['private', 'stakeholders', 'public'] as const
const input = 'border border-surface-200 rounded px-2 py-1.5 text-sm w-full'
const KINDS = ['governance', 'leadership', 'academic', 'professional', 'support', 'other']

async function squarePhoto(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const side = Math.min(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = 600
  canvas.height = 600
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('process')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 600, 600)
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 600, 600)
  return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('process'))), 'image/jpeg', 0.85))
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">{label}{children}</label>
}

export default function StaffDirectoryAdmin() {
  const tx = useTx('auto.componentsStaffStaffDirectoryAdmin')
  const t = useTranslations('staffDirectoryAdmin')
  const db = useMemo(() => createClient() as any, [])
  const [ov, setOv] = useState<Row | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'overview' | 'people' | 'structure' | 'import' | 'requests' | 'preview' | 'enquiries'>('overview')
  const [form, setForm] = useState<Form | null>(null)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [st, setSt] = useState<Row>({})
  const [cats, setCats] = useState<Row[]>([])
  const [units, setUnits] = useState<Row[]>([])
  const [newUnit, setNewUnit] = useState('')
  const [consent, setConsent] = useState(false)
  const [rows, setRows] = useState<Row[]>([])
  const [pv, setPv] = useState<Row[] | null>(null)
  const [pvLevel, setPvLevel] = useState(0)
  const [enq, setEnq] = useState<Row[]>([])

  const load = useCallback(async () => {
    const { data, error: e } = await db.rpc('school_staff_admin_overview')
    if (e) { setError(e.message); return }
    setError(null)
    setOv(data as Row)
    setSt((data as Row).settings ?? { enabled: false, public_visible: false, allow_indexing: true, heading: 'Meet Our School Team', intro: '', show_biographies: true, show_qualifications: true, office_email: '', office_phone: '' })
    setCats((data as Row).categories ?? [])
    setUnits((data as Row).units ?? [])
  }, [db])
  useEffect(() => { void load() }, [load])
  const loadEnq = useCallback(async () => { const { data } = await db.rpc('school_staff_enquiries'); setEnq((data as Row[]) ?? []) }, [db])
  useEffect(() => { if (tab === 'enquiries') void loadEnq() }, [tab, loadEnq])

  async function run(fn: string, args: object, ok?: string): Promise<any> {
    setBusy(true)
    const { data, error: e } = await db.rpc(fn, args)
    setBusy(false)
    if (e) { toast.error(e.message); return null }
    if (ok) toast.success(ok)
    await load()
    return data ?? true
  }

  const profiles: Row[] = ov?.profiles ?? []
  const shown = profiles.filter((p) => !q.trim() || `${p.display_name} ${p.designation}`.toLowerCase().includes(q.trim().toLowerCase()))
  const stats: Row = ov?.stats ?? {}

  function edit(p: Row) {
    setConsent(!!p.photo_consent)
    setForm({ ...BLANK, id: p.id, display_name: p.display_name ?? '', designation: p.designation ?? '', summary: p.summary ?? '', qualifications: p.qualifications ?? '', years_experience: p.years_experience ?? '', biography: p.biography ?? '',
      category_id: p.category_id ?? '', unit_id: p.unit_id ?? '', user_id: p.user_id ?? '', email: p.email ?? '', work_phone: p.work_phone ?? '', extension: p.extension ?? '', whatsapp: p.whatsapp ?? '', office_location: p.office_location ?? '',
      office_hours: p.office_hours ?? '', email_visibility: p.email_visibility, phone_visibility: p.phone_visibility, whatsapp_visibility: p.whatsapp_visibility, office_visibility: p.office_visibility, visibility: p.visibility, also: (p.also ?? []).join('\n') })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    const { id, also, ...rest } = form
    const r = await run('school_staff_save_profile', { p_id: id || null, p_fields: { ...rest, also: also.split('\n').map((x) => x.trim()).filter(Boolean) } }, t('savePrompt'))
    if (r) setForm(null)
  }

  async function photo(file: File | undefined) {
    if (!file || !form?.id) return
    if (!consent) { toast.error(t('photoConsentRequired')); return }
    try {
      setBusy(true)
      const blob = await squarePhoto(file)
      const fd = new FormData()
      fd.set('id', form.id)
      fd.set('consent', 'yes')
      fd.set('file', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
      const res = await fetch('/api/staff-directory/photo', { method: 'POST', body: fd })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) toast.error(d.error ?? t('photoFail'))
      else toast.success(t('photoSaved'))
    } catch { toast.error(t('photoReadFail')) }
    setBusy(false)
    await load()
  }
  async function removePhoto() {
    if (!form?.id) return
    const fd = new FormData()
    fd.set('id', form.id)
    fd.set('remove', '1')
    await fetch('/api/staff-directory/photo', { method: 'POST', body: fd })
    setConsent(false)
    await load()
  }

  function parseFile(file: File | undefined) {
    if (!file) return
    const norm = (list: Row[]) => list.map((r) => {
      const k: Row = {}
      for (const [key, v] of Object.entries(r)) k[key.toLowerCase().trim()] = typeof v === 'string' ? v.trim() : v
      return { name: String(k.name ?? k['full name'] ?? ''), designation: String(k.designation ?? k.position ?? ''), category: String(k.category ?? ''), unit: String(k.unit ?? k.department ?? k.section ?? ''), account_email: String(k['account email'] ?? k.account_email ?? k['staff email'] ?? '') }
    })
    if (/\.(xlsx|xls)$/i.test(file.name)) {
      file.arrayBuffer().then((buf) => { const wb = XLSX.read(buf); setRows(norm(XLSX.utils.sheet_to_json<Row>(wb.Sheets[wb.SheetNames[0]]))) })
    } else {
      Papa.parse<Row>(file, { header: true, skipEmptyLines: true, complete: (r) => setRows(norm(r.data)) })
    }
  }

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!ov) return <p className="text-sm text-ink-muted">{t('loading')}</p>

  const Tab = ({ k, label }: { k: typeof tab; label: string }) => <button type="button" onClick={() => setTab(k)} className={`px-3 py-1.5 text-sm rounded ${tab === k ? 'bg-brand-600 text-white' : 'border border-surface-200 text-ink-muted'}`}>{label}</button>
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? ''
  const visLabel = (v: string) => v === 'private' ? t('visNotShown') : v === 'stakeholders' ? t('visStakeholders') : t('visPublic')
  const seenBy = (p: Row) => p.visibility === 'public' ? t('seenByEveryone') : p.visibility === 'stakeholders' ? t('seenByCommunity') : t('seenByStaff')

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div><h1 className="page-title mb-1">{t('title')}</h1><p className="page-subtitle">{t('subtitle')}</p></div>
      <div className="flex flex-wrap gap-2">
        <Tab k="overview" label={t('tabOverview')} />
        <Tab k="people" label={t('tabPeople', { count: profiles.length })} />
        <Tab k="structure" label={t('tabStructure')} />
        <Tab k="import" label={t('tabImport')} />
        <Tab k="requests" label={t('tabRequests', { count: (ov.corrections ?? []).filter((c: Row) => c.status === 'open').length })} />
        <Tab k="preview" label={t('tabPreview')} />
        <Tab k="enquiries" label={t('tabEnquiries')} />
      </div>

      {tab === 'overview' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[[t('statActiveEmployees'), stats.active_employees], [t('statPublished'), stats.published], [t('statUnpublished'), stats.unpublished], [t('statMissingPhoto'), stats.missing_photo], [t('statMissingContact'), stats.missing_contact], [t('statWithoutProfile'), stats.without_profile], [t('statArchived'), stats.archived]].map(([l, v]) => (
              <div key={String(l)} className="card p-3"><p className="text-xs text-ink-muted">{String(l)}</p><p className="text-2xl font-bold text-ink">{String(v ?? 0)}</p></div>))}
          </div>
          {stats.by_category && Object.keys(stats.by_category).length > 0 && <p className="text-sm text-ink-muted">{t('byGroup', { list: Object.entries(stats.by_category).map(([k, v]) => `${k} ${v}`).join(', ') })}</p>}
          <form className="card p-4 flex flex-col gap-3" onSubmit={async (e) => { e.preventDefault(); await run('school_staff_save_settings', { p_fields: st }, t('settingsSaved')) }}>
            <h2 className="font-semibold text-ink">{t('pageSettings')}</h2>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!st.enabled} onChange={(e) => setSt({ ...st, enabled: e.target.checked })} /> {t('settingEnabled')}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!st.public_visible} onChange={(e) => setSt({ ...st, public_visible: e.target.checked })} /> {t('settingPublic')}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.allow_indexing !== false} onChange={(e) => setSt({ ...st, allow_indexing: e.target.checked })} /> {t('settingIndexing')}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.show_biographies !== false} onChange={(e) => setSt({ ...st, show_biographies: e.target.checked })} /> {t('settingBiographies')}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.show_qualifications !== false} onChange={(e) => setSt({ ...st, show_qualifications: e.target.checked })} /> {t('settingQualifications')}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.show_in_nav !== false} onChange={(e) => setSt({ ...st, show_in_nav: e.target.checked })} /> {t('settingNav')}</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.show_featured_home !== false} onChange={(e) => setSt({ ...st, show_featured_home: e.target.checked })} /> {t('settingFeaturedHome')}</label>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label={t('fieldPageHeading')}><input className={input} value={st.heading ?? ''} onChange={(e) => setSt({ ...st, heading: e.target.value })} /></Field>
              <Field label={t('fieldIntroduction')}><input className={input} value={st.intro ?? ''} onChange={(e) => setSt({ ...st, intro: e.target.value })} /></Field>
              <Field label={t('fieldOfficeEmail')}><input className={input} value={st.office_email ?? ''} onChange={(e) => setSt({ ...st, office_email: e.target.value })} /></Field>
              <Field label={t('fieldOfficePhone')}><input className={input} value={st.office_phone ?? ''} onChange={(e) => setSt({ ...st, office_phone: e.target.value })} /></Field>
            </div>
            <div className="flex items-center gap-3"><button type="submit" disabled={busy} className="btn-primary btn">{t('saveSettings')}</button>
              {ov.site_host && <a className="text-sm text-brand-600 underline" href={`https://${ov.site_host}/our-team`} target="_blank" rel="noopener noreferrer">{t('openOnSite', { host: ov.site_host })}</a>}</div>
          </form>
        </div>
      )}

      {tab === 'people' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2 items-center"><input className={input + ' max-w-xs'} placeholder={t('searchPeople')} value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="button" className="btn-primary btn" onClick={() => { setConsent(false); setForm({ ...BLANK }) }}>{t('addPerson')}</button></div>
          {(ov.candidates ?? []).length > 0 && (
            <details className="card p-3"><summary className="cursor-pointer text-sm font-medium text-ink">{t('staffAccountsWithoutProfile', { count: ov.candidates.length })}</summary>
              <ul className="mt-2 flex flex-col gap-1 text-sm">{ov.candidates.map((c: Row) => (
                <li key={c.user_id} className="flex items-center justify-between gap-2"><span>{c.name} <span className="text-ink-faint">({String(c.role).replace(/_/g, ' ')})</span></span>
                  <button type="button" className="btn-secondary btn" onClick={() => { setConsent(false); setForm({ ...BLANK, user_id: c.user_id, display_name: c.name ?? '', designation: String(c.role).replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase()) }) }}>{t('createProfile')}</button></li>))}</ul></details>)}
          {shown.length === 0 ? <p className="text-sm text-ink-muted">{t('noProfilesYet')}</p> : (
            <ul className="flex flex-col gap-2">{shown.map((p, i) => (
              <li key={p.id} className="card p-3 flex flex-wrap items-center gap-3">
                {p.photo_path && p.photo_consent ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/our-team/photo/${p.id}`} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="h-12 w-12 rounded-full bg-surface-100" />}
                <div className="flex-1 min-w-[12rem]"><p className="font-medium text-ink">{p.display_name} {p.is_featured && <span className="text-xs text-amber-600">{t('featured')}</span>}</p>
                  <p className="text-xs text-ink-muted">{p.designation}{p.category_id ? ` | ${catName(p.category_id)}` : ''} | {p.status}{p.status === 'published' ? ` | ${seenBy(p)}` : ''}{p.owner_restricted ? ` | ${t('hiddenByStaff')}` : ''}{p.account_active === false ? ` | ${t('accountInactive')}` : ''}</p></div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="btn-secondary btn" onClick={() => edit(p)}>{t('edit')}</button>
                  {p.status === 'draft' && <button type="button" className="btn-primary btn" disabled={busy} onClick={() => run('school_staff_set_status', { p_id: p.id, p_action: 'publish' }, t('published'))}>{t('publish')}</button>}
                  {p.status === 'published' && <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_set_status', { p_id: p.id, p_action: 'unpublish' }, t('unpublished'))}>{t('unpublish')}</button>}
                  {p.status !== 'archived' && <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_set_status', { p_id: p.id, p_action: p.is_featured ? 'unfeature' : 'feature' })}>{p.is_featured ? t('unfeature') : t('feature')}</button>}
                  {p.status !== 'archived' && <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => { const r = window.prompt(t('archivePrompt')); if (r) void run('school_staff_set_status', { p_id: p.id, p_action: 'archive', p_reason: r }, t('archived')) }}>{t('archive')}</button>}
                  {p.status === 'archived' && <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_set_status', { p_id: p.id, p_action: 'restore' }, t('restored'))}>{t('restore')}</button>}
                  <button type="button" className="btn-secondary btn" disabled={busy || i === 0 || !!q} onClick={() => { const ids = profiles.map((x) => x.id); const k = ids.indexOf(p.id); [ids[k - 1], ids[k]] = [ids[k], ids[k - 1]]; void run('school_staff_reorder', { p_ids: ids }) }}>{t('up')}</button>
                  <button type="button" className="btn-secondary btn" disabled={busy || i === shown.length - 1 || !!q} onClick={() => { const ids = profiles.map((x) => x.id); const k = ids.indexOf(p.id); [ids[k + 1], ids[k]] = [ids[k], ids[k + 1]]; void run('school_staff_reorder', { p_ids: ids }) }}>{t('down')}</button>
                </div></li>))}</ul>)}

          {form && (
            <form onSubmit={save} className="card p-4 flex flex-col gap-3 border-2 border-brand-200">
              <h2 className="font-semibold text-ink">{form.id ? t('editProfile') : t('newProfile')}</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label={t('fieldFullName')}><input className={input} required value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></Field>
                <Field label={t('fieldOfficialPosition')}><input className={input} required list="positions" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></Field>
                <Field label={t('fieldGroup')}><select className={input} value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}><option value="">{t('none')}</option>{cats.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                <Field label={t('fieldDepartment')}><select className={input} value={form.unit_id} onChange={(e) => setForm({ ...form, unit_id: e.target.value })}><option value="">{t('none')}</option>{units.filter((u) => u.is_active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
                <Field label={t('fieldResponsibilitiesShort')}><input className={input} maxLength={400} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
                <Field label={t('fieldOtherResponsibilities')}><textarea className={input} rows={2} value={form.also} onChange={(e) => setForm({ ...form, also: e.target.value })} /></Field>
                <Field label={t('fieldQualifications')}><input className={input} maxLength={400} value={form.qualifications} onChange={(e) => setForm({ ...form, qualifications: e.target.value })} /></Field>
                <Field label={t('fieldYearsExperience')}><input className={input} inputMode="numeric" value={String(form.years_experience)} onChange={(e) => setForm({ ...form, years_experience: e.target.value.replace(/[^0-9]/g, '') })} /></Field>
              </div>
              <Field label={t('fieldBiography')}><textarea className={input} rows={3} maxLength={2000} value={form.biography} onChange={(e) => setForm({ ...form, biography: e.target.value })} /></Field>
              <Field label={t('fieldVisibility')}><select className={input} value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })}><option value="public">{t('visibilityPublic')}</option><option value="stakeholders">{t('visibilityStakeholders')}</option><option value="staff">{t('visibilityStaff')}</option></select></Field>
              <fieldset className="grid sm:grid-cols-2 gap-3"><legend className="text-xs font-medium text-ink-muted mb-1">{t('contactLegend')}</legend>
                {([['email', t('fieldOfficialEmail'), 'email_visibility'], ['work_phone', t('fieldWorkTelephone'), 'phone_visibility'], ['whatsapp', t('fieldWhatsapp'), 'whatsapp_visibility'], ['office_location', t('fieldOfficeLocation'), 'office_visibility']] as [keyof Form, string, keyof Form][]).map(([f, label, v]) => (
                  <div key={f} className="flex flex-col gap-1"><Field label={label}><input className={input} value={String(form[f])} onChange={(e) => setForm({ ...form, [f]: e.target.value })} /></Field>
                    <select className={input} aria-label={t('whoSeesLabel', { label })} value={String(form[v])} onChange={(e) => setForm({ ...form, [v]: e.target.value })}>{VIS_KEYS.map((k) => <option key={k} value={k}>{visLabel(k)}</option>)}</select></div>))}
                <Field label={t('fieldExtension')}><input className={input} value={form.extension} onChange={(e) => setForm({ ...form, extension: e.target.value })} /></Field>
                <Field label={t('fieldOfficeHours')}><input className={input} value={form.office_hours} onChange={(e) => setForm({ ...form, office_hours: e.target.value })} /></Field>
              </fieldset>
              {form.id ? (
                <div className="flex flex-col gap-2 border-t border-surface-200 pt-3"><p className="text-xs font-medium text-ink-muted">{t('photographNote')}</p>
                  <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> {t('photoConsent')}</label>
                  <div className="flex items-center gap-3"><input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = '' }} />
                    <button type="button" className="btn-secondary btn" onClick={removePhoto}>{t('removePhotograph')}</button></div></div>
              ) : <p className="text-xs text-ink-muted">{t('saveProfileFirst')}</p>}
              <div className="flex gap-2"><button type="submit" disabled={busy} className="btn-primary btn">{t('save')}</button><button type="button" className="btn-secondary btn" onClick={() => setForm(null)}>{t('cancel')}</button></div>
              <datalist id="positions">{SUGGESTED.map((s) => <option key={s} value={s} />)}</datalist>
            </form>)}
        </div>
      )}

      {tab === 'structure' && (
        <div className="flex flex-col gap-5">
          <div className="card p-4 flex flex-col gap-3"><div className="flex items-center justify-between"><h2 className="font-semibold text-ink">{t('groups')}</h2>
            <button type="button" className="btn-secondary btn" disabled={busy} onClick={async () => { const n = await run('school_staff_seed_defaults', {}); if (n !== null) toast.success(t('suggestedGroupsAdded', { count: n === true ? 0 : n })) }}>{t('addSuggestedGroups')}</button></div>
            <p className="text-xs text-ink-muted">{t('suggestedGroupsNote')}</p>
            {cats.map((c, i) => (
              <div key={c.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                <input className={input + ' sm:col-span-2'} value={c.name} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, name: e.target.value } : x))} />
                <select className={input} value={c.kind} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, kind: e.target.value } : x))}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
                <input className={input} inputMode="numeric" value={c.sort_order} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, sort_order: Number(e.target.value.replace(/[^0-9]/g, '')) } : x))} />
                <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={c.show_on_page} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, show_on_page: e.target.checked } : x))} /> {t('show')}</label>
                <div className="flex items-center gap-2"><label className="text-xs flex items-center gap-1"><input type="checkbox" checked={c.is_active} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, is_active: e.target.checked } : x))} /> {t('active')}</label>
                  <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_upsert_category', { p_id: c.id, p_name: c.name, p_kind: c.kind, p_sort: c.sort_order, p_show: c.show_on_page, p_active: c.is_active }, t('savePrompt'))}>{t('save')}</button></div>
              </div>))}
            <button type="button" className="btn-secondary btn self-start" disabled={busy} onClick={() => { const n = window.prompt(t('newGroupPrompt')); if (n) void run('school_staff_upsert_category', { p_id: null, p_name: n, p_kind: 'other', p_sort: 100, p_show: true, p_active: true }, t('added')) }}>{t('addGroup')}</button></div>
          <div className="card p-4 flex flex-col gap-3"><h2 className="font-semibold text-ink">{t('departmentsAndSections')}</h2>
            {units.map((u, i) => (
              <div key={u.id} className="flex flex-wrap items-center gap-2"><input className={input + ' max-w-xs'} value={u.name} onChange={(e) => setUnits(units.map((x, k) => k === i ? { ...x, name: e.target.value } : x))} />
                <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={u.is_active} onChange={(e) => setUnits(units.map((x, k) => k === i ? { ...x, is_active: e.target.checked } : x))} /> {t('active')}</label>
                <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_upsert_unit', { p_id: u.id, p_name: u.name, p_sort: u.sort_order, p_active: u.is_active }, t('savePrompt'))}>{t('save')}</button></div>))}
            <div className="flex gap-2"><input className={input + ' max-w-xs'} placeholder={t('newDepartmentPh')} value={newUnit} onChange={(e) => setNewUnit(e.target.value)} />
              <button type="button" className="btn-secondary btn" disabled={busy || !newUnit.trim()} onClick={async () => { if (await run('school_staff_upsert_unit', { p_id: null, p_name: newUnit, p_sort: 100, p_active: true }, t('added'))) setNewUnit('') }}>{t('add')}</button></div></div>
        </div>
      )}

      {tab === 'import' && (
        <div className="card p-4 flex flex-col gap-3"><h2 className="font-semibold text-ink">{t('importTitle')}</h2>
          <p className="text-sm text-ink-muted">{t('importDesc')}</p>
          <button type="button" className="btn-secondary btn self-start" onClick={() => { const blob = new Blob(['name,designation,category,unit,account email\n'], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'staff-directory-template.csv'; a.click() }}>{t('downloadTemplate')}</button>
          <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => parseFile(e.target.files?.[0])} />
          {rows.length > 0 && <div className="flex items-center gap-3"><span className="text-sm">{t('rowsReady', { count: rows.length })}</span>
            <button type="button" className="btn-primary btn" disabled={busy} onClick={async () => { const r = await run('school_staff_import', { p_rows: rows }); if (r && r !== true) { toast.success(t('importResult', { added: r.added, duplicates: r.duplicates, invalid: r.invalid, unknown: r.unknown_category })); setRows([]) } }}>{t('import')}</button></div>}</div>
      )}

      {tab === 'requests' && (
        <div className="card p-4 flex flex-col gap-3"><h2 className="font-semibold text-ink">{t('requestsTitle')}</h2>
          {(ov.corrections ?? []).length === 0 ? <p className="text-sm text-ink-muted">{t('noRequests')}</p> : (ov.corrections as Row[]).map((c) => (
            <div key={c.id} className="border border-surface-200 rounded p-3 text-sm"><p><strong>{c.subject}</strong> - {c.by ?? t('staffMemberFallback')} - {c.status}</p>{c.details && <p className="text-ink-muted">{c.details}</p>}{c.note && <p className="text-xs text-ink-muted">{tx('reply')} {c.note}</p>}
              {c.status === 'open' && <div className="mt-2 flex gap-2">{(['resolved', 'declined'] as const).map((s) => <button key={s} type="button" className="btn-secondary btn" disabled={busy} onClick={() => { const n = window.prompt(t('requestNotePrompt')) ?? ''; void run('school_staff_resolve_correction', { p_id: c.id, p_status: s, p_note: n }, t('updated')) }}>{s === 'resolved' ? t('markDone') : t('decline')}</button>)}</div>}</div>))}
        </div>
      )}

      {tab === 'preview' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2"><span className="text-sm">{t('showMeWhat')}</span>
            <select className={input + ' max-w-xs'} value={pvLevel} onChange={(e) => { setPvLevel(Number(e.target.value)); setPv(null) }}><option value={0}>{t('previewVisitor')}</option><option value={1}>{t('previewStakeholder')}</option><option value={2}>{t('previewStaff')}</option></select>
            <button type="button" className="btn-primary btn" disabled={busy} onClick={async () => { const { data, error: e } = await db.rpc('school_staff_preview', { p_level: pvLevel }); if (e) toast.error(e.message); else setPv((data as Row).profiles ?? []) }}>{t('showPreview')}</button></div>
          <p className="text-xs text-ink-muted">{t('previewNote')}</p>
          {pv && (pv.length === 0 ? <p className="text-sm text-ink-muted">{t('nobodyShown')}</p> : <div className="rounded-lg bg-slate-50 p-4"><TeamSections profiles={pv as any} b={{ name: t('yourSchool'), motto: null, primary: '#1d4ed8', secondary: '#0f172a', logo: null, phone: st.office_phone || null, email: st.office_email || null }} /></div>)}
        </div>
      )}

      {tab === 'enquiries' && (
        <div className="card p-4 flex flex-col gap-3"><h2 className="font-semibold text-ink">{t('enquiriesTitle')}</h2>
          {enq.length === 0 ? <p className="text-sm text-ink-muted">{t('noMessages')}</p> : enq.map((m) => (
            <div key={m.id} className="border border-surface-200 rounded p-3 text-sm"><p><strong>{m.name}</strong> - {[m.email, m.phone].filter(Boolean).join(' / ')} - {m.status}{m.about ? ` - ${t('about')} ${m.about}` : ''}{m.emailed ? ` - ${t('emailed')}` : ` - ${t('notEmailed')}`}</p><p className="whitespace-pre-wrap text-ink-muted">{m.message}</p>
              <div className="mt-2 flex gap-2">{(['read', 'closed'] as const).filter((s) => s !== m.status).map((s) => <button key={s} type="button" className="btn-secondary btn" onClick={async () => { const { error: e } = await db.rpc('school_staff_enquiry_set_status', { p_id: m.id, p_status: s }); if (e) toast.error(e.message); else void loadEnq() }}>{s === 'read' ? t('markAsRead') : t('close')}</button>)}</div></div>))}
        </div>
      )}
    </div>
  )
}