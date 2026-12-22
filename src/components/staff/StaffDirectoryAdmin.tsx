'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import toast from 'react-hot-toast'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { createClient } from '@/lib/supabase/client'
import { TeamSections } from '@/components/site/TeamCards'

type Row = Record<string, any>
const SUGGESTED = ['Proprietor', 'Proprietress', 'Founder', 'Board Chairman', 'Board Member', 'Head Teacher', 'Principal', 'Vice Principal', 'Deputy Head Teacher', 'School Administrator', 'Director of Studies', 'Academic Coordinator', 'School Secretary',
  'Nursery Teacher', 'Primary Teacher', 'Subject Teacher', 'Class Teacher', 'Head of Department', 'Special Education Teacher', 'Examination Officer', 'Guidance and Counselling Officer', 'Librarian', 'Bursar', 'Accountant', 'ICT Officer',
  'Laboratory Technician', 'School Nurse', 'Counsellor', 'Sports Coordinator', 'Career Officer', 'Security Personnel', 'Transport Manager', 'Driver', 'Cleaner', 'Maintenance Personnel', 'Catering Staff']
const BLANK = { id: '', display_name: '', designation: '', summary: '', qualifications: '', years_experience: '', biography: '', category_id: '', unit_id: '', user_id: '', email: '', work_phone: '', extension: '', whatsapp: '',
  office_location: '', office_hours: '', email_visibility: 'private', phone_visibility: 'private', whatsapp_visibility: 'private', office_visibility: 'private', visibility: 'staff', also: '' }
type Form = typeof BLANK
const VIS = [['private', 'Not shown'], ['stakeholders', 'Signed-in school community'], ['public', 'Everyone']]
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
    const r = await run('school_staff_save_profile', { p_id: id || null, p_fields: { ...rest, also: also.split('\n').map((x) => x.trim()).filter(Boolean) } }, 'Saved.')
    if (r) setForm(null)
  }

  async function photo(file: File | undefined) {
    if (!file || !form?.id) return
    if (!consent) { toast.error('Confirm the school has the staff member\'s permission to publish the photograph.'); return }
    try {
      setBusy(true)
      const blob = await squarePhoto(file)
      const fd = new FormData()
      fd.set('id', form.id)
      fd.set('consent', 'yes')
      fd.set('file', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
      const res = await fetch('/api/staff-directory/photo', { method: 'POST', body: fd })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) toast.error(d.error ?? 'Could not save the photograph.')
      else toast.success('Photograph saved.')
    } catch { toast.error('That image could not be read.') }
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
  if (!ov) return <p className="text-sm text-ink-muted">Loading...</p>

  const Tab = ({ k, label }: { k: typeof tab; label: string }) => <button type="button" onClick={() => setTab(k)} className={`px-3 py-1.5 text-sm rounded ${tab === k ? 'bg-brand-600 text-white' : 'border border-surface-200 text-ink-muted'}`}>{label}</button>
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? ''

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div><h1 className="page-title mb-1">Staff directory</h1><p className="page-subtitle">Choose who appears on your school&apos;s Meet Our School Team page, and exactly what is shown about each person.</p></div>
      <div className="flex flex-wrap gap-2"><Tab k="overview" label="Overview and settings" /><Tab k="people" label={`People (${profiles.length})`} /><Tab k="structure" label="Groups and sections" /><Tab k="import" label="Import" /><Tab k="requests" label={`Requests (${(ov.corrections ?? []).filter((c: Row) => c.status === 'open').length})`} /><Tab k="preview" label="Preview" /><Tab k="enquiries" label="Enquiries" /></div>

      {tab === 'overview' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[['Active employees', stats.active_employees], ['Published', stats.published], ['Not published', stats.unpublished], ['Missing photograph', stats.missing_photo], ['Missing approved contact', stats.missing_contact], ['Staff accounts without a profile', stats.without_profile], ['Archived', stats.archived]].map(([l, v]) => (
              <div key={String(l)} className="card p-3"><p className="text-xs text-ink-muted">{String(l)}</p><p className="text-2xl font-bold text-ink">{String(v ?? 0)}</p></div>))}
          </div>
          {stats.by_category && Object.keys(stats.by_category).length > 0 && <p className="text-sm text-ink-muted">By group: {Object.entries(stats.by_category).map(([k, v]) => `${k} ${v}`).join(', ')}</p>}
          <form className="card p-4 flex flex-col gap-3" onSubmit={async (e) => { e.preventDefault(); await run('school_staff_save_settings', { p_fields: st }, 'Settings saved.') }}>
            <h2 className="font-semibold text-ink">Page settings</h2>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!st.enabled} onChange={(e) => setSt({ ...st, enabled: e.target.checked })} /> Switch on the Meet Our School Team page</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!st.public_visible} onChange={(e) => setSt({ ...st, public_visible: e.target.checked })} /> Open the page to the public (otherwise only the signed-in school community sees it)</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.allow_indexing !== false} onChange={(e) => setSt({ ...st, allow_indexing: e.target.checked })} /> Let search engines list the public page</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.show_biographies !== false} onChange={(e) => setSt({ ...st, show_biographies: e.target.checked })} /> Show biographies</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.show_qualifications !== false} onChange={(e) => setSt({ ...st, show_qualifications: e.target.checked })} /> Show qualifications and years of experience</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.show_in_nav !== false} onChange={(e) => setSt({ ...st, show_in_nav: e.target.checked })} /> Add an &quot;Our Team&quot; link to the school website menu</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={st.show_featured_home !== false} onChange={(e) => setSt({ ...st, show_featured_home: e.target.checked })} /> Show featured people on the school homepage</label>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Page heading"><input className={input} value={st.heading ?? ''} onChange={(e) => setSt({ ...st, heading: e.target.value })} /></Field>
              <Field label="Introduction"><input className={input} value={st.intro ?? ''} onChange={(e) => setSt({ ...st, intro: e.target.value })} /></Field>
              <Field label="School office email (shown when a person has no approved direct contact)"><input className={input} value={st.office_email ?? ''} onChange={(e) => setSt({ ...st, office_email: e.target.value })} /></Field>
              <Field label="School office phone (same)"><input className={input} value={st.office_phone ?? ''} onChange={(e) => setSt({ ...st, office_phone: e.target.value })} /></Field>
            </div>
            <div className="flex items-center gap-3"><button type="submit" disabled={busy} className="btn-primary btn">Save settings</button>
              {ov.site_host && <a className="text-sm text-brand-600 underline" href={`https://${ov.site_host}/our-team`} target="_blank" rel="noopener noreferrer">Open the page on {ov.site_host}</a>}</div>
          </form>
        </div>
      )}

      {tab === 'people' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2 items-center"><input className={input + ' max-w-xs'} placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="button" className="btn-primary btn" onClick={() => { setConsent(false); setForm({ ...BLANK }) }}>Add a person</button></div>
          {(ov.candidates ?? []).length > 0 && (
            <details className="card p-3"><summary className="cursor-pointer text-sm font-medium text-ink">Staff accounts without a profile ({ov.candidates.length})</summary>
              <ul className="mt-2 flex flex-col gap-1 text-sm">{ov.candidates.map((c: Row) => (
                <li key={c.user_id} className="flex items-center justify-between gap-2"><span>{c.name} <span className="text-ink-faint">({String(c.role).replace(/_/g, ' ')})</span></span>
                  <button type="button" className="btn-secondary btn" onClick={() => { setConsent(false); setForm({ ...BLANK, user_id: c.user_id, display_name: c.name ?? '', designation: String(c.role).replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase()) }) }}>Create profile</button></li>))}</ul></details>)}
          {shown.length === 0 ? <p className="text-sm text-ink-muted">No profiles yet. Add the people you want parents and visitors to meet.</p> : (
            <ul className="flex flex-col gap-2">{shown.map((p, i) => (
              <li key={p.id} className="card p-3 flex flex-wrap items-center gap-3">
                {p.photo_path && p.photo_consent ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/our-team/photo/${p.id}`} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="h-12 w-12 rounded-full bg-surface-100" />}
                <div className="flex-1 min-w-[12rem]"><p className="font-medium text-ink">{p.display_name} {p.is_featured && <span className="text-xs text-amber-600">featured</span>}</p>
                  <p className="text-xs text-ink-muted">{p.designation}{p.category_id ? ` | ${catName(p.category_id)}` : ''} | {p.status}{p.status === 'published' ? ` | seen by ${p.visibility === 'public' ? 'everyone' : p.visibility === 'stakeholders' ? 'signed-in community' : 'school staff'}` : ''}{p.owner_restricted ? ' | hidden by the staff member' : ''}{p.account_active === false ? ' | account inactive' : ''}</p></div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="btn-secondary btn" onClick={() => edit(p)}>Edit</button>
                  {p.status === 'draft' && <button type="button" className="btn-primary btn" disabled={busy} onClick={() => run('school_staff_set_status', { p_id: p.id, p_action: 'publish' }, 'Published.')}>Publish</button>}
                  {p.status === 'published' && <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_set_status', { p_id: p.id, p_action: 'unpublish' }, 'Unpublished.')}>Unpublish</button>}
                  {p.status !== 'archived' && <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_set_status', { p_id: p.id, p_action: p.is_featured ? 'unfeature' : 'feature' })}>{p.is_featured ? 'Unfeature' : 'Feature'}</button>}
                  {p.status !== 'archived' && <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => { const r = window.prompt('Why is this profile being archived? (for example: left the school)'); if (r) void run('school_staff_set_status', { p_id: p.id, p_action: 'archive', p_reason: r }, 'Archived.') }}>Archive</button>}
                  {p.status === 'archived' && <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_set_status', { p_id: p.id, p_action: 'restore' }, 'Restored as a draft.')}>Restore</button>}
                  <button type="button" className="btn-secondary btn" disabled={busy || i === 0 || !!q} onClick={() => { const ids = profiles.map((x) => x.id); const k = ids.indexOf(p.id); [ids[k - 1], ids[k]] = [ids[k], ids[k - 1]]; void run('school_staff_reorder', { p_ids: ids }) }}>Up</button>
                  <button type="button" className="btn-secondary btn" disabled={busy || i === shown.length - 1 || !!q} onClick={() => { const ids = profiles.map((x) => x.id); const k = ids.indexOf(p.id); [ids[k + 1], ids[k]] = [ids[k], ids[k + 1]]; void run('school_staff_reorder', { p_ids: ids }) }}>Down</button>
                </div></li>))}</ul>)}

          {form && (
            <form onSubmit={save} className="card p-4 flex flex-col gap-3 border-2 border-brand-200">
              <h2 className="font-semibold text-ink">{form.id ? 'Edit profile' : 'New profile'}</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Full name *"><input className={input} required value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></Field>
                <Field label="Official position *"><input className={input} required list="positions" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></Field>
                <Field label="Group"><select className={input} value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}><option value="">None</option>{cats.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                <Field label="Department or section"><select className={input} value={form.unit_id} onChange={(e) => setForm({ ...form, unit_id: e.target.value })}><option value="">None</option>{units.filter((u) => u.is_active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
                <Field label="Responsibilities (short)"><input className={input} maxLength={400} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
                <Field label="Other responsibilities (one per line)"><textarea className={input} rows={2} value={form.also} onChange={(e) => setForm({ ...form, also: e.target.value })} /></Field>
                <Field label="Qualifications (optional)"><input className={input} maxLength={400} value={form.qualifications} onChange={(e) => setForm({ ...form, qualifications: e.target.value })} /></Field>
                <Field label="Years of experience (optional)"><input className={input} inputMode="numeric" value={String(form.years_experience)} onChange={(e) => setForm({ ...form, years_experience: e.target.value.replace(/[^0-9]/g, '') })} /></Field>
              </div>
              <Field label="Biography (optional)"><textarea className={input} rows={3} maxLength={2000} value={form.biography} onChange={(e) => setForm({ ...form, biography: e.target.value })} /></Field>
              <Field label="Who may see this profile"><select className={input} value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })}><option value="public">Everyone (public page)</option><option value="stakeholders">Signed-in school community</option><option value="staff">School staff only</option></select></Field>
              <fieldset className="grid sm:grid-cols-2 gap-3"><legend className="text-xs font-medium text-ink-muted mb-1">Approved contact details. Nothing is shown unless you choose who may see it. Use school contacts, not personal numbers.</legend>
                {([['email', 'Official email', 'email_visibility'], ['work_phone', 'Work telephone', 'phone_visibility'], ['whatsapp', 'WhatsApp (business)', 'whatsapp_visibility'], ['office_location', 'Office location', 'office_visibility']] as [keyof Form, string, keyof Form][]).map(([f, label, v]) => (
                  <div key={f} className="flex flex-col gap-1"><Field label={label}><input className={input} value={String(form[f])} onChange={(e) => setForm({ ...form, [f]: e.target.value })} /></Field>
                    <select className={input} aria-label={`Who sees ${label}`} value={String(form[v])} onChange={(e) => setForm({ ...form, [v]: e.target.value })}>{VIS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>))}
                <Field label="Telephone extension"><input className={input} value={form.extension} onChange={(e) => setForm({ ...form, extension: e.target.value })} /></Field>
                <Field label="Office hours"><input className={input} value={form.office_hours} onChange={(e) => setForm({ ...form, office_hours: e.target.value })} /></Field>
              </fieldset>
              {form.id ? (
                <div className="flex flex-col gap-2 border-t border-surface-200 pt-3"><p className="text-xs font-medium text-ink-muted">Photograph (cropped square and compressed automatically)</p>
                  <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> The school has this person&apos;s permission to publish their photograph.</label>
                  <div className="flex items-center gap-3"><input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = '' }} />
                    <button type="button" className="btn-secondary btn" onClick={removePhoto}>Remove photograph</button></div></div>
              ) : <p className="text-xs text-ink-muted">Save the profile first, then add a photograph.</p>}
              <div className="flex gap-2"><button type="submit" disabled={busy} className="btn-primary btn">Save</button><button type="button" className="btn-secondary btn" onClick={() => setForm(null)}>Cancel</button></div>
              <datalist id="positions">{SUGGESTED.map((s) => <option key={s} value={s} />)}</datalist>
            </form>)}
        </div>
      )}

      {tab === 'structure' && (
        <div className="flex flex-col gap-5">
          <div className="card p-4 flex flex-col gap-3"><div className="flex items-center justify-between"><h2 className="font-semibold text-ink">Groups</h2>
            <button type="button" className="btn-secondary btn" disabled={busy} onClick={async () => { const n = await run('school_staff_seed_defaults', {}); if (n !== null) toast.success(`${n === true ? 0 : n} suggested group(s) added.`) }}>Add suggested groups</button></div>
            <p className="text-xs text-ink-muted">These are suggestions. Rename, reorder, hide or add your own. You do not need every group.</p>
            {cats.map((c, i) => (
              <div key={c.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                <input className={input + ' sm:col-span-2'} value={c.name} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, name: e.target.value } : x))} />
                <select className={input} value={c.kind} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, kind: e.target.value } : x))}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
                <input className={input} inputMode="numeric" value={c.sort_order} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, sort_order: Number(e.target.value.replace(/[^0-9]/g, '')) } : x))} />
                <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={c.show_on_page} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, show_on_page: e.target.checked } : x))} /> Show</label>
                <div className="flex items-center gap-2"><label className="text-xs flex items-center gap-1"><input type="checkbox" checked={c.is_active} onChange={(e) => setCats(cats.map((x, k) => k === i ? { ...x, is_active: e.target.checked } : x))} /> Active</label>
                  <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_upsert_category', { p_id: c.id, p_name: c.name, p_kind: c.kind, p_sort: c.sort_order, p_show: c.show_on_page, p_active: c.is_active }, 'Saved.')}>Save</button></div>
              </div>))}
            <button type="button" className="btn-secondary btn self-start" disabled={busy} onClick={() => { const n = window.prompt('Name of the new group'); if (n) void run('school_staff_upsert_category', { p_id: null, p_name: n, p_kind: 'other', p_sort: 100, p_show: true, p_active: true }, 'Added.') }}>Add a group</button></div>
          <div className="card p-4 flex flex-col gap-3"><h2 className="font-semibold text-ink">Departments and sections</h2>
            {units.map((u, i) => (
              <div key={u.id} className="flex flex-wrap items-center gap-2"><input className={input + ' max-w-xs'} value={u.name} onChange={(e) => setUnits(units.map((x, k) => k === i ? { ...x, name: e.target.value } : x))} />
                <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={u.is_active} onChange={(e) => setUnits(units.map((x, k) => k === i ? { ...x, is_active: e.target.checked } : x))} /> Active</label>
                <button type="button" className="btn-secondary btn" disabled={busy} onClick={() => run('school_staff_upsert_unit', { p_id: u.id, p_name: u.name, p_sort: u.sort_order, p_active: u.is_active }, 'Saved.')}>Save</button></div>))}
            <div className="flex gap-2"><input className={input + ' max-w-xs'} placeholder="New department or section" value={newUnit} onChange={(e) => setNewUnit(e.target.value)} />
              <button type="button" className="btn-secondary btn" disabled={busy || !newUnit.trim()} onClick={async () => { if (await run('school_staff_upsert_unit', { p_id: null, p_name: newUnit, p_sort: 100, p_active: true }, 'Added.')) setNewUnit('') }}>Add</button></div></div>
        </div>
      )}

      {tab === 'import' && (
        <div className="card p-4 flex flex-col gap-3"><h2 className="font-semibold text-ink">Import from Excel or CSV</h2>
          <p className="text-sm text-ink-muted">Columns: name, designation, category, unit, account email (optional, links the profile to an existing staff account). People are added as drafts with every contact detail hidden. Duplicates are skipped.</p>
          <button type="button" className="btn-secondary btn self-start" onClick={() => { const blob = new Blob(['name,designation,category,unit,account email\n'], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'staff-directory-template.csv'; a.click() }}>Download the template</button>
          <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => parseFile(e.target.files?.[0])} />
          {rows.length > 0 && <div className="flex items-center gap-3"><span className="text-sm">{rows.length} row(s) ready.</span>
            <button type="button" className="btn-primary btn" disabled={busy} onClick={async () => { const r = await run('school_staff_import', { p_rows: rows }); if (r && r !== true) { toast.success(`Added ${r.added}. Skipped ${r.duplicates} duplicate(s), ${r.invalid} incomplete row(s). ${r.unknown_category} unknown group(s).`); setRows([]) } }}>Import</button></div>}</div>
      )}

      {tab === 'requests' && (
        <div className="card p-4 flex flex-col gap-3"><h2 className="font-semibold text-ink">Correction and restriction requests</h2>
          {(ov.corrections ?? []).length === 0 ? <p className="text-sm text-ink-muted">No requests.</p> : (ov.corrections as Row[]).map((c) => (
            <div key={c.id} className="border border-surface-200 rounded p-3 text-sm"><p><strong>{c.subject}</strong> - {c.by ?? 'Staff member'} - {c.status}</p>{c.details && <p className="text-ink-muted">{c.details}</p>}{c.note && <p className="text-xs text-ink-muted">Reply: {c.note}</p>}
              {c.status === 'open' && <div className="mt-2 flex gap-2">{(['resolved', 'declined'] as const).map((s) => <button key={s} type="button" className="btn-secondary btn" disabled={busy} onClick={() => { const n = window.prompt('Note for the staff member (optional)') ?? ''; void run('school_staff_resolve_correction', { p_id: c.id, p_status: s, p_note: n }, 'Updated.') }}>{s === 'resolved' ? 'Mark done' : 'Decline'}</button>)}</div>}</div>))}
        </div>
      )}

      {tab === 'preview' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2"><span className="text-sm">Show me what</span>
            <select className={input + ' max-w-xs'} value={pvLevel} onChange={(e) => { setPvLevel(Number(e.target.value)); setPv(null) }}><option value={0}>a visitor to the website</option><option value={1}>a signed-in parent or student</option><option value={2}>school staff</option></select>
            <button type="button" className="btn-primary btn" disabled={busy} onClick={async () => { const { data, error: e } = await db.rpc('school_staff_preview', { p_level: pvLevel }); if (e) toast.error(e.message); else setPv((data as Row).profiles ?? []) }}>Show preview</button></div>
          <p className="text-xs text-ink-muted">The preview includes drafts as if they were published, so you can check before publishing. Colours here are approximate; the live page uses your school colours.</p>
          {pv && (pv.length === 0 ? <p className="text-sm text-ink-muted">Nobody would be shown to this audience.</p> : <div className="rounded-lg bg-slate-50 p-4"><TeamSections profiles={pv as any} b={{ name: 'Your school', motto: null, primary: '#1d4ed8', secondary: '#0f172a', logo: null, phone: st.office_phone || null, email: st.office_email || null }} /></div>)}
        </div>
      )}

      {tab === 'enquiries' && (
        <div className="card p-4 flex flex-col gap-3"><h2 className="font-semibold text-ink">Messages from the team page</h2>
          {enq.length === 0 ? <p className="text-sm text-ink-muted">No messages.</p> : enq.map((m) => (
            <div key={m.id} className="border border-surface-200 rounded p-3 text-sm"><p><strong>{m.name}</strong> - {[m.email, m.phone].filter(Boolean).join(' / ')} - {m.status}{m.about ? ` - about ${m.about}` : ''}{m.emailed ? ' - emailed' : ' - not emailed'}</p><p className="whitespace-pre-wrap text-ink-muted">{m.message}</p>
              <div className="mt-2 flex gap-2">{(['read', 'closed'] as const).filter((s) => s !== m.status).map((s) => <button key={s} type="button" className="btn-secondary btn" onClick={async () => { const { error: e } = await db.rpc('school_staff_enquiry_set_status', { p_id: m.id, p_status: s }); if (e) toast.error(e.message); else void loadEnq() }}>{s === 'read' ? 'Mark as read' : 'Close'}</button>)}</div></div>))}
        </div>
      )}
    </div>
  )
}