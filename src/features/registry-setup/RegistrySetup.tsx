'use client'
// FILE: src/features/registry-setup/RegistrySetup.tsx
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
type Notice = { kind: 'ok' | 'error'; text: string } | null
type Run = (fn: string, args: Row, okText: string) => Promise<boolean>

const input = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const primary = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'
const ghost = 'rounded border border-surface-200 text-xs px-2 py-1 text-ink-muted hover:bg-surface-50 disabled:opacity-60'
const card = 'bg-white border border-surface-200 rounded-lg p-5 space-y-4'
const th = 'text-left text-xs font-semibold text-ink-muted px-2 py-1.5 border-b border-surface-200'
const td = 'px-2 py-1.5 text-sm text-ink border-b border-surface-100 align-top'

const nameOf = (r?: Row | null) => String(r?.name ?? r?.label ?? r?.title ?? r?.code ?? r?.id ?? '')
const progLabel = (p: Row) => [p.code, p.name ?? p.title].filter(Boolean).join(' - ') || String(p.id)
const iso = (v: string) => (v ? new Date(v).toISOString() : null)
const fmt = (v?: string | null) => (v ? new Date(v).toLocaleString() : '-')
const clean = (v: string) => (v.trim() === '' ? null : v.trim())

export default function RegistrySetup() {
  const [supabase] = useState(() => createClient())
  const [data, setData] = useState<Row | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)

  const load = useCallback(async () => {
    const { data: d, error } = await supabase.rpc('get_registry_setup')
    if (error) setNotice({ kind: 'error', text: error.message })
    else setData(d as Row)
  }, [supabase])

  useEffect(() => { load() }, [load])

  const run: Run = async (fn, args, okText) => {
    setBusy(true)
    setNotice(null)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) { setNotice({ kind: 'error', text: error.message }); return false }
    setNotice({ kind: 'ok', text: okText })
    await load()
    return true
  }

  if (!data) {
    return <div className="text-sm text-ink-muted">{notice ? <p className="text-red-600">{notice.text}</p> : 'Loading...'}</div>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-ink">Registry setup</h1>
        <p className="text-sm text-ink-muted mt-1">
          Set these up in order: admission intakes, matriculation number formats, then curriculum versions. Academic sessions and programmes come from the Programmes and Setup Status pages.
        </p>
      </div>

      {notice && (
        <p role="status" className={`text-sm rounded px-3 py-2 ${notice.kind === 'ok' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
          {notice.text}
        </p>
      )}

      {(data.sessions?.length ?? 0) === 0 || (data.programmes?.length ?? 0) === 0 ? (
        <p className="text-sm rounded px-3 py-2 bg-amber-50 text-amber-800">
          {(data.sessions?.length ?? 0) === 0 ? 'No academic sessions exist yet. ' : ''}
          {(data.programmes?.length ?? 0) === 0 ? 'No programmes exist yet. ' : ''}
          Create them first, then return here.
        </p>
      ) : null}

      <IntakeSection data={data} run={run} busy={busy} />
      <FormatSection data={data} run={run} busy={busy} />
      <VersionSection data={data} run={run} busy={busy} />
    </div>
  )
}

type SectionProps = { data: Row; run: Run; busy: boolean }

function IntakeSection({ data, run, busy }: SectionProps) {
  const empty = { id: '', name: '', session: '', opens: '', closes: '', prefix: '', template: '', padding: '', status: '' }
  const [f, setF] = useState(empty)
  const sessions: Row[] = data.sessions ?? []
  const sessionName = (id: string) => nameOf(sessions.find((s) => s.id === id)) || '-'

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const ok = await run('upsert_admission_intake', {
      p_id: f.id || null, p_name: f.name, p_entry_session_id: f.session || null,
      p_opens_at: iso(f.opens), p_closes_at: iso(f.closes),
      p_prefix: clean(f.prefix), p_template: clean(f.template),
      p_seq_padding: f.padding ? Number(f.padding) : null, p_status: clean(f.status),
    }, 'Intake saved.')
    if (ok) setF(empty)
  }

  return (
    <section className={card}>
      <h2 className="text-base font-semibold text-ink">1. Admission intakes</h2>
      <p className="text-sm text-ink-muted">An intake ties applicants to an entry session and sets how admission numbers are generated. Leave prefix, template and padding blank to keep the defaults.</p>
      <table className="w-full">
        <thead><tr><th className={th}>Intake</th><th className={th}>Entry session</th><th className={th}>Opens</th><th className={th}>Closes</th><th className={th}>Status</th><th className={th}></th></tr></thead>
        <tbody>
          {(data.intakes ?? []).map((i: Row) => (
            <tr key={i.id}>
              <td className={td}>{i.name}</td><td className={td}>{sessionName(i.entry_session_id)}</td>
              <td className={td}>{fmt(i.opens_at)}</td><td className={td}>{fmt(i.closes_at)}</td><td className={td}>{i.status ?? '-'}</td>
              <td className={td}>
                <button className={ghost} onClick={() => setF({ id: i.id, name: i.name ?? '', session: i.entry_session_id ?? '', opens: '', closes: '',
                  prefix: i.admission_prefix ?? '', template: i.admission_template ?? '', padding: i.seq_padding ? String(i.seq_padding) : '', status: i.status ?? '' })}>Edit</button>
              </td>
            </tr>
          ))}
          {(data.intakes ?? []).length === 0 && <tr><td className={td} colSpan={6}>No intakes yet.</td></tr>}
        </tbody>
      </table>
      <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="text-xs font-medium text-ink-muted">Name<input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
        <label className="text-xs font-medium text-ink-muted">Entry session
          <select className={input} value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })} required>
            <option value="">Select...</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>{nameOf(s)}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-ink-muted">Status
          <select className={input} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="">Keep default</option><option value="draft">draft</option><option value="open">open</option><option value="closed">closed</option>
          </select>
        </label>
        <label className="text-xs font-medium text-ink-muted">Opens<input type="datetime-local" className={input} value={f.opens} onChange={(e) => setF({ ...f, opens: e.target.value })} /></label>
        <label className="text-xs font-medium text-ink-muted">Closes<input type="datetime-local" className={input} value={f.closes} onChange={(e) => setF({ ...f, closes: e.target.value })} /></label>
        <label className="text-xs font-medium text-ink-muted">Admission number prefix<input className={input} value={f.prefix} onChange={(e) => setF({ ...f, prefix: e.target.value })} /></label>
        <label className="text-xs font-medium text-ink-muted">Admission number template<input className={input} value={f.template} onChange={(e) => setF({ ...f, template: e.target.value })} /></label>
        <label className="text-xs font-medium text-ink-muted">Number padding<input type="number" min={1} max={12} className={input} value={f.padding} onChange={(e) => setF({ ...f, padding: e.target.value })} /></label>
        <div className="flex items-end gap-2">
          <button className={primary} disabled={busy}>{f.id ? 'Update intake' : 'Create intake'}</button>
          {f.id && <button type="button" className={ghost} onClick={() => setF(empty)}>Cancel</button>}
        </div>
      </form>
      <p className="text-xs text-ink-muted">When editing, leave the dates blank to keep the existing dates.</p>
    </section>
  )
}

function FormatSection({ data, run, busy }: SectionProps) {
  const empty = { id: '', programme: '', degree: '', studentType: '', prefix: '', template: '{PREFIX}/{YY}/{SEQ}', padding: '4', active: true }
  const [f, setF] = useState(empty)
  const programmes: Row[] = data.programmes ?? []
  const degrees = Array.from(new Set(programmes.map((p) => p.degree_type).filter(Boolean))) as string[]
  const progName = (id?: string | null) => (id ? progLabel(programmes.find((p) => p.id === id) ?? { id }) : 'All programmes')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const ok = await run('upsert_matric_format', {
      p_id: f.id || null, p_programme_id: f.programme || null, p_degree_type: clean(f.degree), p_student_type: clean(f.studentType),
      p_prefix: f.prefix, p_template: f.template, p_seq_padding: f.padding ? Number(f.padding) : null, p_is_active: f.active,
    }, 'Matriculation format saved.')
    if (ok) setF(empty)
  }

  return (
    <section className={card}>
      <h2 className="text-base font-semibold text-ink">2. Matriculation number formats</h2>
      <p className="text-sm text-ink-muted">
        Tokens: {'{PREFIX} {YEAR} {YY} {PROG} {DEPT} {FAC} {CAMPUS} {SEQ}'}. The template must contain {'{SEQ}'}. The most specific active format wins: programme, then degree type, then student type. Changing a format affects only numbers issued afterwards.
      </p>
      <table className="w-full">
        <thead><tr><th className={th}>Applies to</th><th className={th}>Degree type</th><th className={th}>Student type</th><th className={th}>Template</th><th className={th}>Active</th><th className={th}></th></tr></thead>
        <tbody>
          {(data.formats ?? []).map((m: Row) => (
            <tr key={m.id}>
              <td className={td}>{progName(m.programme_id)}</td><td className={td}>{m.degree_type ?? 'Any'}</td><td className={td}>{m.student_type ?? 'Any'}</td>
              <td className={td}><code>{m.template}</code> <span className="text-xs text-ink-muted">prefix {m.prefix || '-'}, pad {m.seq_padding}</span></td>
              <td className={td}>{m.is_active ? 'Yes' : 'No'}</td>
              <td className={td}>
                <button className={ghost} onClick={() => setF({ id: m.id, programme: m.programme_id ?? '', degree: m.degree_type ?? '', studentType: m.student_type ?? '',
                  prefix: m.prefix ?? '', template: m.template ?? '', padding: String(m.seq_padding ?? 4), active: !!m.is_active })}>Edit</button>
              </td>
            </tr>
          ))}
          {(data.formats ?? []).length === 0 && <tr><td className={td} colSpan={6}>No formats yet. Matriculation cannot generate numbers until one exists.</td></tr>}
        </tbody>
      </table>
      <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="text-xs font-medium text-ink-muted">Programme
          <select className={input} value={f.programme} onChange={(e) => setF({ ...f, programme: e.target.value })}>
            <option value="">All programmes</option>
            {programmes.map((p) => <option key={p.id} value={p.id}>{progLabel(p)}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-ink-muted">Degree type
          <select className={input} value={f.degree} onChange={(e) => setF({ ...f, degree: e.target.value })}>
            <option value="">Any</option>
            {degrees.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-ink-muted">Student type (optional)<input className={input} value={f.studentType} onChange={(e) => setF({ ...f, studentType: e.target.value })} /></label>
        <label className="text-xs font-medium text-ink-muted">Prefix<input className={input} value={f.prefix} onChange={(e) => setF({ ...f, prefix: e.target.value })} /></label>
        <label className="text-xs font-medium text-ink-muted">Template<input className={input} value={f.template} onChange={(e) => setF({ ...f, template: e.target.value })} required /></label>
        <label className="text-xs font-medium text-ink-muted">Sequence padding<input type="number" min={1} max={12} className={input} value={f.padding} onChange={(e) => setF({ ...f, padding: e.target.value })} /></label>
        <label className="text-sm text-ink flex items-center gap-2"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
        <div className="flex items-end gap-2">
          <button className={primary} disabled={busy}>{f.id ? 'Update format' : 'Add format'}</button>
          {f.id && <button type="button" className={ghost} onClick={() => setF(empty)}>Cancel</button>}
        </div>
      </form>
    </section>
  )
}

function VersionSection({ data, run, busy }: SectionProps) {
  const [f, setF] = useState({ programme: '', label: '', year: String(new Date().getFullYear()) })
  const [mapSession, setMapSession] = useState<Record<string, string>>({})
  const programmes: Row[] = data.programmes ?? []
  const sessions: Row[] = data.sessions ?? []
  const progName = (id: string) => progLabel(programmes.find((p) => p.id === id) ?? { id })
  const sessName = (id: string) => nameOf(sessions.find((s) => s.id === id)) || id

  async function create(e: React.FormEvent) {
    e.preventDefault()
    const ok = await run('create_curriculum_version', { p_programme_id: f.programme, p_label: f.label, p_version_year: Number(f.year) }, 'Curriculum version created as a draft.')
    if (ok) setF({ ...f, label: '' })
  }

  return (
    <section className={card}>
      <h2 className="text-base font-semibold text-ink">3. Curriculum versions</h2>
      <p className="text-sm text-ink-muted">
        Create a version, attach the programme&apos;s existing curricula for that year, approve it, then map it to the entry sessions it applies to. New students are assigned the version mapped to their programme and entry session. Approving a new version never changes students already admitted.
      </p>
      <table className="w-full">
        <thead><tr><th className={th}>Programme</th><th className={th}>Version</th><th className={th}>Year</th><th className={th}>Status</th><th className={th}>Entry sessions</th><th className={th}>Actions</th></tr></thead>
        <tbody>
          {(data.versions ?? []).map((v: Row) => {
            const approved = v.status === 'approved'
            return (
              <tr key={v.id}>
                <td className={td}>{progName(v.programme_id)}</td><td className={td}>{v.label}</td><td className={td}>{v.version_year}</td><td className={td}>{v.status}</td>
                <td className={td}>{(v.session_ids ?? []).length ? (v.session_ids as string[]).map(sessName).join(', ') : '-'}</td>
                <td className={td}>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {!approved && <button className={ghost} disabled={busy} onClick={() => run('attach_curricula_to_version', { p_version_id: v.id }, 'Curricula for this year attached.')}>Attach curricula</button>}
                    {!approved && <button className={ghost} disabled={busy} onClick={() => run('approve_curriculum_version', { p_version_id: v.id }, 'Version approved.')}>Approve</button>}
                    {approved && (
                      <>
                        <select className="border border-surface-200 rounded text-xs px-1.5 py-1 bg-white" value={mapSession[v.id] ?? ''} onChange={(e) => setMapSession({ ...mapSession, [v.id]: e.target.value })}>
                          <option value="">Entry session...</option>
                          {sessions.map((s) => <option key={s.id} value={s.id}>{nameOf(s)}</option>)}
                        </select>
                        <button className={ghost} disabled={busy || !mapSession[v.id]} onClick={() => run('map_version_to_intake', { p_version_id: v.id, p_session_id: mapSession[v.id] }, 'Version mapped to the entry session.')}>Map</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
          {(data.versions ?? []).length === 0 && <tr><td className={td} colSpan={6}>No curriculum versions yet.</td></tr>}
        </tbody>
      </table>
      <form onSubmit={create} className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <label className="text-xs font-medium text-ink-muted">Programme
          <select className={input} value={f.programme} onChange={(e) => setF({ ...f, programme: e.target.value })} required>
            <option value="">Select...</option>
            {programmes.map((p) => <option key={p.id} value={p.id}>{progLabel(p)}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-ink-muted">Label<input className={input} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} required placeholder="e.g. 2026 curriculum" /></label>
        <label className="text-xs font-medium text-ink-muted">Version year<input type="number" className={input} value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} required /></label>
        <div className="flex items-end"><button className={primary} disabled={busy}>Create version</button></div>
      </form>
    </section>
  )
}