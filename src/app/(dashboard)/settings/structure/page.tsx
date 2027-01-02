'use client'
// FILE: src/app/(dashboard)/settings/structure/page.tsx
import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'
const ghost = 'rounded border border-surface-200 text-xs px-2 py-1 text-ink-muted hover:bg-surface-50 disabled:opacity-60'
const card = 'card p-5 flex flex-col gap-3'

const KIND_KEYS: Record<string, string> = { faculty: 'kind_faculty', school: 'kind_school', college: 'kind_college' }
const GROUP_KEYS: Record<string, string> = { undergraduate: 'group_undergraduate', postgraduate: 'group_postgraduate', sub_degree: 'group_sub_degree', vocational: 'group_vocational', other: 'group_other' }
const MODEL_KEYS: Record<string, string> = { coursework: 'model_coursework', research: 'model_research', mixed: 'model_mixed', competency: 'model_competency' }
const MONTH_NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

export default function StructurePage() {
  const t = useTranslations('structurePage')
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

  if (!d) return <p className="text-sm text-ink-muted">{msg ? msg.text : t('loading')}</p>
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
      <option value="">{t('notAssigned')}</option>
      {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  )
  const setUnit = (f: Row, patch: Row) => call('set_academic_unit', {
    p_faculty_id: f.id, p_unit_kind: patch.unit_kind ?? f.unit_kind, p_parent_faculty_id: 'parent' in patch ? patch.parent : f.parent_faculty_id,
    p_dean_user_id: 'dean' in patch ? patch.dean : f.dean_user_id }, t('toastStructureUpdated'))

  function UnitCard({ f, nested }: { f: Row; nested?: boolean }) {
    return (
      <div className={`border border-surface-200 rounded-lg p-3 flex flex-col gap-2 ${nested ? 'ml-6 bg-surface-50' : ''}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-ink">{f.name}</span>
          {f.code && <span className="text-xs text-ink-muted">{f.code}</span>}
          {!f.is_active && <span className="text-xs text-amber-700">{t('inactive')}</span>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <select aria-label={t('unitTypeAria', { name: f.name })} className={field} disabled={busy} value={f.unit_kind} onChange={(e) => setUnit(f, { unit_kind: e.target.value })}>
            {Object.entries(KIND_KEYS).map(([k, key]) => <option key={k} value={k}>{t(key as any)}</option>)}
          </select>
          <select aria-label={t('unitParentAria', { name: f.name })} className={field} disabled={busy || f.unit_kind === 'college'} value={f.parent_faculty_id ?? ''}
            onChange={(e) => setUnit(f, { parent: e.target.value || null })}>
            <option value="">{t('directUnderInstitution')}</option>
            {colleges.filter((c) => c.id !== f.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {personSelect(f.dean_user_id, (v) => setUnit(f, { dean: v }), t('unitDeanAria', { name: f.name }))}
        </div>
        <p className="text-xs text-ink-muted">{t('deanLastBox')}</p>
        {(f.departments ?? []).map((dep: Row) => (
          <div key={dep.id} className="grid grid-cols-1 md:grid-cols-3 gap-2 items-center border-t border-surface-100 pt-2">
            <span className="text-sm text-ink">{dep.name} <span className="text-xs text-ink-muted">{t('programmesCount', { n: dep.programme_count })}</span></span>
            <span className="text-xs text-ink-muted md:text-right">{t('hodLabel')}</span>
            {personSelect(dep.hod_user_id, (v) => call('set_department_head', { p_department_id: dep.id, p_user_id: v }, t('toastHodSaved')), t('unitHodAria', { name: dep.name }))}
          </div>
        ))}
        {(f.departments ?? []).length === 0 && <p className="text-xs text-ink-muted">{t('noDepartments')}</p>}
        {childrenOf(f.id).map((c) => <UnitCard key={c.id} f={c} nested />)}
      </div>
    )
  }

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}

      <section className={card}>
        <h2 className="font-semibold text-sm text-ink">{t('identityTitle')}</h2>
        <p className="text-sm text-ink-muted">{t('identityHint')}</p>
        <form className="grid grid-cols-1 md:grid-cols-3 gap-3" onSubmit={(e) => { e.preventDefault(); call('save_institution_identity', {
          p_short_name: id.short_name, p_ownership: id.ownership, p_timezone: id.timezone, p_official_language: id.official_language,
          p_registrar_name: id.registrar_name, p_registrar_email: id.registrar_email, p_session_start_month: id.session_start_month ? Number(id.session_start_month) : null }, t('toastIdentitySaved')) }}>
          <label className="text-xs font-medium text-ink-muted">{t('fieldShortName')}<input className={field} value={id.short_name} onChange={(e) => setId({ ...id, short_name: e.target.value })} disabled={!isAdmin} /></label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldOwnership')}
            <input className={field} list="ownership-options" value={id.ownership} onChange={(e) => setId({ ...id, ownership: e.target.value })} disabled={!isAdmin} />
            <datalist id="ownership-options"><option value="Federal" /><option value="State" /><option value="Private" /><option value="Mission" /></datalist>
          </label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldOfficialLanguage')}<input className={field} value={id.official_language} onChange={(e) => setId({ ...id, official_language: e.target.value })} disabled={!isAdmin} /></label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldTimezone')}
            <input className={field} list="tz-options" value={id.timezone} onChange={(e) => setId({ ...id, timezone: e.target.value })} disabled={!isAdmin} />
            <datalist id="tz-options">{tz.map((z) => <option key={z} value={z} />)}</datalist>
          </label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldSessionStart')}
            <select className={field} value={id.session_start_month} onChange={(e) => setId({ ...id, session_start_month: e.target.value })} disabled={!isAdmin}>
              <option value="">{t('notSet')}</option>{MONTH_NUMS.map((m) => <option key={m} value={m}>{t(`month_${m}` as any)}</option>)}
            </select>
          </label>
          <span />
          <label className="text-xs font-medium text-ink-muted">{t('fieldRegistrarName')}<input className={field} value={id.registrar_name} onChange={(e) => setId({ ...id, registrar_name: e.target.value })} disabled={!isAdmin} /></label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldRegistrarEmail')}<input type="email" className={field} value={id.registrar_email} onChange={(e) => setId({ ...id, registrar_email: e.target.value })} disabled={!isAdmin} /></label>
          {isAdmin && <div className="flex items-end"><button className={btn} disabled={busy}>{t('btnSaveIdentity')}</button></div>}
        </form>
      </section>

      <section className={card}>
        <h2 className="font-semibold text-sm text-ink">{t('hierarchyTitle')}</h2>
        <p className="text-sm text-ink-muted">{t('hierarchyHint')}</p>
        {top.length === 0 && <p className="text-sm text-ink-muted">{t('noFaculties')}</p>}
        {top.map((f) => <UnitCard key={f.id} f={f} />)}
      </section>

      <section className={card}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-semibold text-sm text-ink">{t('qualsTitle')}</h2>
          <button className={ghost} disabled={busy} onClick={async () => { setBusy(true); const { data, error } = await supabase.rpc('seed_suggested_qualifications'); setBusy(false);
            if (error) setMsg({ ok: false, text: error.message }); else { setMsg({ ok: true, text: t('toastQualsAdded', { n: data }) }); load() } }}>{t('btnAddSuggestedQuals')}</button>
        </div>
        <p className="text-sm text-ink-muted">{t('qualsHint')}</p>
        <table className="w-full text-sm">
          <thead><tr>{[t('thQualification'), t('thLevel'), t('thProgression'), t('thYears'), t('thActive'), ''].map((h) => <th key={h} className="text-left text-xs font-semibold text-ink-muted px-2 py-1.5 border-b border-surface-200">{h}</th>)}</tr></thead>
          <tbody>
            {quals.map((x) => (
              <tr key={x.id} className="border-b border-surface-100">
                <td className="px-2 py-1.5">{x.label}</td><td className="px-2 py-1.5">{t(GROUP_KEYS[x.level_group] as any)}</td><td className="px-2 py-1.5">{t(MODEL_KEYS[x.progression_model] as any)}</td>
                <td className="px-2 py-1.5">{x.default_duration_years ?? '-'}</td><td className="px-2 py-1.5">{x.is_active ? t('yes') : t('no')}</td>
                <td className="px-2 py-1.5"><button className={ghost} onClick={() => setQ({ id: x.id, key: x.key, label: x.label, level_group: x.level_group, progression_model: x.progression_model, years: x.default_duration_years ? String(x.default_duration_years) : '', active: x.is_active })}>{t('edit')}</button></td>
              </tr>
            ))}
            {quals.length === 0 && <tr><td className="px-2 py-2 text-ink-muted" colSpan={6}>{t('noQuals')}</td></tr>}
          </tbody>
        </table>
        <form className="grid grid-cols-1 md:grid-cols-3 gap-3" onSubmit={async (e) => { e.preventDefault(); const ok = await call('upsert_qualification_type', {
          p_id: q.id || null, p_key: q.key, p_label: q.label, p_level_group: q.level_group, p_progression_model: q.progression_model,
          p_default_duration_years: q.years ? Number(q.years) : null, p_is_active: q.active }, t('toastQualSaved'))
          if (ok) setQ({ id: '', key: '', label: '', level_group: 'undergraduate', progression_model: 'coursework', years: '', active: true }) }}>
          <label className="text-xs font-medium text-ink-muted">{t('fieldLabel')}<input className={field} value={q.label} onChange={(e) => setQ({ ...q, label: e.target.value })} required /></label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldKey')}<input className={field} value={q.key} disabled={!!q.id} onChange={(e) => setQ({ ...q, key: e.target.value })} required pattern="[a-z][a-z0-9_]{1,39}" /></label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldNormalDuration')}<input type="number" step="0.5" min="0.5" className={field} value={q.years} onChange={(e) => setQ({ ...q, years: e.target.value })} /></label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldLevel')}
            <select className={field} value={q.level_group} onChange={(e) => setQ({ ...q, level_group: e.target.value })}>{Object.entries(GROUP_KEYS).map(([k, key]) => <option key={k} value={k}>{t(key as any)}</option>)}</select>
          </label>
          <label className="text-xs font-medium text-ink-muted">{t('fieldProgression')}
            <select className={field} value={q.progression_model} onChange={(e) => setQ({ ...q, progression_model: e.target.value })}>{Object.entries(MODEL_KEYS).map(([k, key]) => <option key={k} value={k}>{t(key as any)}</option>)}</select>
          </label>
          <div className="flex items-end gap-3"><label className="text-sm text-ink flex items-center gap-2"><input type="checkbox" checked={q.active} onChange={(e) => setQ({ ...q, active: e.target.checked })} /> {t('thActive')}</label>
            <button className={btn} disabled={busy}>{q.id ? t('update') : t('add')}</button></div>
        </form>
      </section>

      <section className={card}>
        <h2 className="font-semibold text-sm text-ink">{t('programmesTitle')}</h2>
        <p className="text-sm text-ink-muted">{t('programmesHint')}</p>
        {programmes.length === 0 && <p className="text-sm text-ink-muted">{t('noProgrammes')}</p>}
        {programmes.map((p) => {
          const e: Row = pEdit[p.id] ?? { qual: p.qualification_type_id ?? '', mode: p.study_mode ?? '', max: p.max_duration_years ? String(p.max_duration_years) : '', entry: p.entry_requirements ?? '' }
          const set = (patch: Row) => setPEdit({ ...pEdit, [p.id]: { ...e, ...patch } })
          return (
            <div key={p.id} className="border border-surface-200 rounded-lg p-3 flex flex-col gap-2">
              <p className="text-sm font-semibold text-ink">{p.name} <span className="text-xs font-normal text-ink-muted">{p.code} - {deptName(p.department_id)}</span></p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <select aria-label={t('progQualAria', { name: p.name })} className={field} value={e.qual} onChange={(ev) => set({ qual: ev.target.value })}>
                  <option value="">{t('qualNotSet')}</option>{quals.filter((x) => x.is_active || x.id === e.qual).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                </select>
                <select aria-label={t('progModeAria', { name: p.name })} className={field} value={e.mode} onChange={(ev) => set({ mode: ev.target.value })}>
                  <option value="">{t('modeNotSet')}</option><option value="full_time">{t('modeFullTime')}</option><option value="part_time">{t('modePartTime')}</option><option value="both">{t('modeBoth')}</option>
                </select>
                <input aria-label={t('progMaxAria', { name: p.name })} type="number" step="0.5" min="0.5" className={field} placeholder={t('maxYearsPlaceholder')} value={e.max} onChange={(ev) => set({ max: ev.target.value })} />
                <button className={btn} disabled={busy} onClick={async () => { const ok = await call('set_programme_classification', {
                  p_programme_id: p.id, p_qualification_type_id: e.qual || null, p_study_mode: e.mode || null, p_max_duration_years: e.max ? Number(e.max) : null, p_entry_requirements: e.entry }, t('toastProgClassSaved'))
                  if (ok) { const n = { ...pEdit }; delete n[p.id]; setPEdit(n) } }}>{t('save')}</button>
              </div>
              <textarea aria-label={t('progEntryAria', { name: p.name })} className={field} rows={2} placeholder={t('entryPlaceholder')} value={e.entry} onChange={(ev) => set({ entry: ev.target.value })} />
            </div>
          )
        })}
      </section>
    </div>
  )
}