'use client'
// FILE: src/app/(dashboard)/settings/structure/page.tsx
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'
const ghost = 'rounded border border-surface-200 text-xs px-2 py-1 text-ink-muted hover:bg-surface-50 disabled:opacity-60'
const card = 'card p-5 flex flex-col gap-3'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const KINDS: Record<string, string> = { faculty: 'Faculty', school: 'School', college: 'College' }
const GROUPS: Record<string, string> = { undergraduate: 'Undergraduate', postgraduate: 'Postgraduate', sub_degree: 'Sub-degree (diploma, certificate)', vocational: 'Vocational', other: 'Other' }
const MODELS: Record<string, string> = { coursework: 'Coursework', research: 'Research', mixed: 'Coursework and research', competency: 'Competency-based' }

export default function StructurePage() {
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [id, setId] = useState({ short_name: '', ownership: '', timezone: '', official_language: '', registrar_name: '', registrar_email: '', session_start_month: '' })
  const [q, setQ] = useState({ id: '', key: '', label: '', level_group: 'undergraduate', progression_model: 'coursework', years: '', active: true })
  const [pEdit, setPEdit] = useState<Record<string, Row>>({})
  const [tz, setTz] = useState<string[]>([])

  useEffect(() => {
    try { setTz((Intl as any).supportedValuesOf('timeZone') as string[]) } catch { setTz([]) }
  }, [])

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_structure_setup')
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setD(data as Row)
    const i = data?.identity ?? {}
    setId({ short_name: i.short_name ?? '', ownership: i.ownership ?? '', timezone: i.timezone ?? '', official_language: i.official_language ?? '',
      registrar_name: i.registrar_name ?? '', registrar_email: i.registrar_email ?? '', session_start_month: i.session_start_month ? String(i.session_start_month) : '' })
  }, [supabase])
  useEffect(() => { load() }, [load])

  async function call(fn: string, args: Row, ok: string) {
    setBusy(true); setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return false }
    setMsg({ ok: true, text: ok }); await load(); return true
  }

  if (!d) return <p className="text-sm text-ink-muted">{msg ? msg.text : 'Loading...'}</p>
  const faculties: Row[] = d.faculties ?? []
  const programmes: Row[] = d.programmes ?? []
  const quals: Row[] = d.qualifications ?? []
  const people: Row[] = d.people ?? []
  const colleges = faculties.filter((f) => f.unit_kind === 'college')
  const top = faculties.filter((f) => !f.parent_faculty_id)
  const childrenOf = (pid: string) => faculties.filter((f) => f.parent_faculty_id === pid)
  const isAdmin: boolean = d.is_admin
  const deptName = (pid?: string) => { for (const f of faculties) for (const x of f.departments ?? []) if (x.id === pid) return `${x.name} (${f.name})`; return '-' }
  const personSelect = (value: string | null, onChange: (v: string | null) => void, label: string) => (
    <select aria-label={label} className={field} disabled={busy} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Not assigned</option>
      {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  )
  const setUnit = (f: Row, patch: Row) => call('set_academic_unit', {
    p_faculty_id: f.id, p_unit_kind: patch.unit_kind ?? f.unit_kind, p_parent_faculty_id: 'parent' in patch ? patch.parent : f.parent_faculty_id,
    p_dean_user_id: 'dean' in patch ? patch.dean : f.dean_user_id }, 'Structure updated.')

  function UnitCard({ f, nested }: { f: Row; nested?: boolean }) {
    return (
      <div className={`border border-surface-200 rounded-lg p-3 flex flex-col gap-2 ${nested ? 'ml-6 bg-surface-50' : ''}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-ink">{f.name}</span>
          {f.code && <span className="text-xs text-ink-muted">{f.code}</span>}
          {!f.is_active && <span className="text-xs text-amber-700">Inactive</span>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <select aria-label={`Type of ${f.name}`} className={field} disabled={busy} value={f.unit_kind} onChange={(e) => setUnit(f, { unit_kind: e.target.value })}>
            {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select aria-label={`Sits under, for ${f.name}`} className={field} disabled={busy || f.unit_kind === 'college'} value={f.parent_faculty_id ?? ''}
            onChange={(e) => setUnit(f, { parent: e.target.value || null })}>
            <option value="">Directly under the institution</option>
            {colleges.filter((c) => c.id !== f.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {personSelect(f.dean_user_id, (v) => setUnit(f, { dean: v }), `Dean of ${f.name}`)}
        </div>
        <p className="text-xs text-ink-muted">Dean or head in the last box.</p>
        {(f.departments ?? []).map((dep: Row) => (
          <div key={dep.id} className="grid grid-cols-1 md:grid-cols-3 gap-2 items-center border-t border-surface-100 pt-2">
            <span className="text-sm text-ink">{dep.name} <span className="text-xs text-ink-muted">{dep.programme_count} programme(s)</span></span>
            <span className="text-xs text-ink-muted md:text-right">Head of department</span>
            {personSelect(dep.hod_user_id, (v) => call('set_department_head', { p_department_id: dep.id, p_user_id: v }, 'Head of department saved.'), `Head of ${dep.name}`)}
          </div>
        ))}
        {(f.departments ?? []).length === 0 && <p className="text-xs text-ink-muted">No departments yet. Add them on the Departments page.</p>}
        {childrenOf(f.id).map((c) => <UnitCard key={c.id} f={c} nested />)}
      </div>
    )
  }

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">Structure and qualifications</h1>
        <p className="page-subtitle">Identity details, how your units are organised, the qualifications you award, and how each programme is classified. Create faculties, departments and programmes on their own pages.</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}

      <section className={card}>
        <h2 className="font-semibold text-sm text-ink">Identity details</h2>
        <p className="text-sm text-ink-muted">Name, address, logo and colours are on the Institution and Branding pages.</p>
        <form className="grid grid-cols-1 md:grid-cols-3 gap-3" onSubmit={(e) => { e.preventDefault(); call('save_institution_identity', {
          p_short_name: id.short_name, p_ownership: id.ownership, p_timezone: id.timezone, p_official_language: id.official_language,
          p_registrar_name: id.registrar_name, p_registrar_email: id.registrar_email, p_session_start_month: id.session_start_month ? Number(id.session_start_month) : null }, 'Identity details saved.') }}>
          <label className="text-xs font-medium text-ink-muted">Short name or acronym<input className={field} value={id.short_name} onChange={(e) => setId({ ...id, short_name: e.target.value })} disabled={!isAdmin} /></label>
          <label className="text-xs font-medium text-ink-muted">Ownership
            <input className={field} list="ownership-options" value={id.ownership} onChange={(e) => setId({ ...id, ownership: e.target.value })} disabled={!isAdmin} />
            <datalist id="ownership-options"><option value="Federal" /><option value="State" /><option value="Private" /><option value="Mission" /></datalist>
          </label>
          <label className="text-xs font-medium text-ink-muted">Official language<input className={field} value={id.official_language} onChange={(e) => setId({ ...id, official_language: e.target.value })} disabled={!isAdmin} /></label>
          <label className="text-xs font-medium text-ink-muted">Time zone
            <input className={field} list="tz-options" value={id.timezone} onChange={(e) => setId({ ...id, timezone: e.target.value })} disabled={!isAdmin} />
            <datalist id="tz-options">{tz.map((z) => <option key={z} value={z} />)}</datalist>
          </label>
          <label className="text-xs font-medium text-ink-muted">Academic year starts in
            <select className={field} value={id.session_start_month} onChange={(e) => setId({ ...id, session_start_month: e.target.value })} disabled={!isAdmin}>
              <option value="">Not set</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </label>
          <span />
          <label className="text-xs font-medium text-ink-muted">Registrar name<input className={field} value={id.registrar_name} onChange={(e) => setId({ ...id, registrar_name: e.target.value })} disabled={!isAdmin} /></label>
          <label className="text-xs font-medium text-ink-muted">Registrar email<input type="email" className={field} value={id.registrar_email} onChange={(e) => setId({ ...id, registrar_email: e.target.value })} disabled={!isAdmin} /></label>
          {isAdmin && <div className="flex items-end"><button className={btn} disabled={busy}>Save identity details</button></div>}
        </form>
      </section>

      <section className={card}>
        <h2 className="font-semibold text-sm text-ink">Academic hierarchy</h2>
        <p className="text-sm text-ink-muted">Colleges can contain faculties or schools. Faculties and schools can also sit directly under the institution. Only departments hold programmes, so nothing existing moves.</p>
        {top.length === 0 && <p className="text-sm text-ink-muted">No faculties or schools yet. Add one on the Faculties page.</p>}
        {top.map((f) => <UnitCard key={f.id} f={f} />)}
      </section>

      <section className={card}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-semibold text-sm text-ink">Qualification types</h2>
          <button className={ghost} disabled={busy} onClick={async () => { setBusy(true); const { data, error } = await supabase.rpc('seed_suggested_qualifications'); setBusy(false);
            if (error) setMsg({ ok: false, text: error.message }); else { setMsg({ ok: true, text: `${data} suggested qualification(s) added. Edit or deactivate any of them.` }); load() } }}>Add suggested qualifications</button>
        </div>
        <p className="text-sm text-ink-muted">Suggestions follow your institution category and are fully editable. Add your own for any award you grant. Research-based types do not use ordinary semester course registration.</p>
        <table className="w-full text-sm">
          <thead><tr>{['Qualification', 'Level', 'Progression', 'Years', 'Active', ''].map((h) => <th key={h} className="text-left text-xs font-semibold text-ink-muted px-2 py-1.5 border-b border-surface-200">{h}</th>)}</tr></thead>
          <tbody>
            {quals.map((x) => (
              <tr key={x.id} className="border-b border-surface-100">
                <td className="px-2 py-1.5">{x.label}</td><td className="px-2 py-1.5">{GROUPS[x.level_group]}</td><td className="px-2 py-1.5">{MODELS[x.progression_model]}</td>
                <td className="px-2 py-1.5">{x.default_duration_years ?? '-'}</td><td className="px-2 py-1.5">{x.is_active ? 'Yes' : 'No'}</td>
                <td className="px-2 py-1.5"><button className={ghost} onClick={() => setQ({ id: x.id, key: x.key, label: x.label, level_group: x.level_group, progression_model: x.progression_model, years: x.default_duration_years ? String(x.default_duration_years) : '', active: x.is_active })}>Edit</button></td>
              </tr>
            ))}
            {quals.length === 0 && <tr><td className="px-2 py-2 text-ink-muted" colSpan={6}>No qualification types yet.</td></tr>}
          </tbody>
        </table>
        <form className="grid grid-cols-1 md:grid-cols-3 gap-3" onSubmit={async (e) => { e.preventDefault(); const ok = await call('upsert_qualification_type', {
          p_id: q.id || null, p_key: q.key, p_label: q.label, p_level_group: q.level_group, p_progression_model: q.progression_model,
          p_default_duration_years: q.years ? Number(q.years) : null, p_is_active: q.active }, 'Qualification type saved.')
          if (ok) setQ({ id: '', key: '', label: '', level_group: 'undergraduate', progression_model: 'coursework', years: '', active: true }) }}>
          <label className="text-xs font-medium text-ink-muted">Label<input className={field} value={q.label} onChange={(e) => setQ({ ...q, label: e.target.value })} required /></label>
          <label className="text-xs font-medium text-ink-muted">Key (letters, digits, underscore)<input className={field} value={q.key} disabled={!!q.id} onChange={(e) => setQ({ ...q, key: e.target.value })} required pattern="[a-z][a-z0-9_]{1,39}" /></label>
          <label className="text-xs font-medium text-ink-muted">Normal duration (years)<input type="number" step="0.5" min="0.5" className={field} value={q.years} onChange={(e) => setQ({ ...q, years: e.target.value })} /></label>
          <label className="text-xs font-medium text-ink-muted">Level
            <select className={field} value={q.level_group} onChange={(e) => setQ({ ...q, level_group: e.target.value })}>{Object.entries(GROUPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <label className="text-xs font-medium text-ink-muted">Progression
            <select className={field} value={q.progression_model} onChange={(e) => setQ({ ...q, progression_model: e.target.value })}>{Object.entries(MODELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <div className="flex items-end gap-3"><label className="text-sm text-ink flex items-center gap-2"><input type="checkbox" checked={q.active} onChange={(e) => setQ({ ...q, active: e.target.checked })} /> Active</label>
            <button className={btn} disabled={busy}>{q.id ? 'Update' : 'Add'}</button></div>
        </form>
      </section>

      <section className={card}>
        <h2 className="font-semibold text-sm text-ink">Programme classification</h2>
        <p className="text-sm text-ink-muted">Attach a qualification type, study mode, maximum completion period and entry requirements to each programme.</p>
        {programmes.length === 0 && <p className="text-sm text-ink-muted">No programmes yet. Add them on the Programmes page.</p>}
        {programmes.map((p) => {
          const e: Row = pEdit[p.id] ?? { qual: p.qualification_type_id ?? '', mode: p.study_mode ?? '', max: p.max_duration_years ? String(p.max_duration_years) : '', entry: p.entry_requirements ?? '' }
          const set = (patch: Row) => setPEdit({ ...pEdit, [p.id]: { ...e, ...patch } })
          return (
            <div key={p.id} className="border border-surface-200 rounded-lg p-3 flex flex-col gap-2">
              <p className="text-sm font-semibold text-ink">{p.name} <span className="text-xs font-normal text-ink-muted">{p.code} - {deptName(p.department_id)}</span></p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <select aria-label={`Qualification for ${p.name}`} className={field} value={e.qual} onChange={(ev) => set({ qual: ev.target.value })}>
                  <option value="">Qualification not set</option>{quals.filter((x) => x.is_active || x.id === e.qual).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                </select>
                <select aria-label={`Study mode for ${p.name}`} className={field} value={e.mode} onChange={(ev) => set({ mode: ev.target.value })}>
                  <option value="">Study mode not set</option><option value="full_time">Full time</option><option value="part_time">Part time</option><option value="both">Full time and part time</option>
                </select>
                <input aria-label={`Maximum years for ${p.name}`} type="number" step="0.5" min="0.5" className={field} placeholder="Maximum years to complete" value={e.max} onChange={(ev) => set({ max: ev.target.value })} />
                <button className={btn} disabled={busy} onClick={async () => { const ok = await call('set_programme_classification', {
                  p_programme_id: p.id, p_qualification_type_id: e.qual || null, p_study_mode: e.mode || null, p_max_duration_years: e.max ? Number(e.max) : null, p_entry_requirements: e.entry }, 'Programme classification saved.')
                  if (ok) { const n = { ...pEdit }; delete n[p.id]; setPEdit(n) } }}>Save</button>
              </div>
              <textarea aria-label={`Entry requirements for ${p.name}`} className={field} rows={2} placeholder="Entry requirements" value={e.entry} onChange={(ev) => set({ entry: ev.target.value })} />
            </div>
          )
        })}
      </section>
    </div>
  )
}
