'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { CheckCircle2, AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { UNI_STAGE_SCHEMAS, UNI_STAGE_ORDER, UNI_TITLES } from '@/lib/ai-setup/university/plan'
import CampusEditor, { campusToDraft, campusPrep } from '@/components/ai-setup/CampusEditor'
import SetupProgressPanel from '../../SetupProgressPanel'

type Row = Record<string, any>
type Col = { key: string; label: string; type?: string }

const SOURCE: Record<string, { label: string; cls: string }> = {
  confirmed: { label: 'Confirmed by you', cls: 'bg-green-50 text-green-700' },
  suggested: { label: 'AI suggestion - needs your confirmation', cls: 'bg-amber-50 text-amber-700' },
}
const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'
const btn2 = 'rounded border border-surface-200 text-sm px-3 py-1.5 disabled:opacity-60'
const clone = (v: any) => JSON.parse(JSON.stringify(v ?? {}))
const s = (v: any) => (v === undefined || v === null ? '' : String(v))
const n = (v: string) => (v === '' ? undefined : Number(v))
const o = (v: string) => (v.trim() === '' ? undefined : v.trim())

function toDraft(stage: string, p: Row): Row {
  const d = clone(p)
  if (stage === 'structure') return {
    faculties: (d.faculties ?? []).map((x: Row) => ({ name: s(x.name), code: s(x.code) })),
    departments: (d.departments ?? []).map((x: Row) => ({ faculty: s(x.faculty), name: s(x.name), code: s(x.code) })),
    programmes: (d.programmes ?? []).map((x: Row) => ({ department: s(x.department), name: s(x.name), code: s(x.code), degree_type: s(x.degree_type), duration_years: s(x.duration_years), min_credit_units: s(x.min_credit_units) })),
  }
  if (stage === 'calendar') return { session_name: s(d.session_name), set_current: d.set_current !== false, terms: (d.terms ?? []).map((t: Row) => ({ name: s(t.name), start_date: s(t.start_date), end_date: s(t.end_date) })) }
  if (stage === 'campuses') return campusToDraft(d) as Row
  return { cohorts: (d.cohorts ?? []).map((c: Row) => ({ name: s(c.name), programme: s(c.programme), level: s(c.level), session: s(c.session), term: s(c.term) })) }
}

function prep(stage: string, d: Row): Row {
  if (stage === 'structure') return {
    faculties: d.faculties.map((x: Row) => ({ name: x.name.trim(), code: o(x.code) })),
    departments: d.departments.map((x: Row) => ({ faculty: x.faculty.trim(), name: x.name.trim(), code: o(x.code) })),
    programmes: d.programmes.map((x: Row) => ({ department: x.department.trim(), name: x.name.trim(), code: o(x.code), degree_type: o(x.degree_type), duration_years: n(x.duration_years), min_credit_units: n(x.min_credit_units) })),
  }
  if (stage === 'calendar') return { session_name: d.session_name, set_current: !!d.set_current, terms: d.terms.map((t: Row) => ({ name: t.name, start_date: t.start_date || undefined, end_date: t.end_date })) }
  if (stage === 'campuses') return campusPrep(d) as Row
  return { cohorts: d.cohorts.map((c: Row) => ({ name: c.name.trim(), programme: c.programme.trim(), level: c.level.trim(), session: c.session.trim(), term: c.term.trim() })) }
}

function Rows({ rows, cols, lock, onChange, blank, max }: { rows: Row[]; cols: Col[]; lock: boolean; onChange: (r: Row[]) => void; blank: Row; max?: number }) {
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2 items-end" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr)) auto` }}>
          {cols.map((c) => (
            <label key={c.key} className="text-xs text-ink-muted">{c.label}
              <input type={c.type ?? 'text'} className={field} disabled={lock} value={r[c.key] ?? ''} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, [c.key]: e.target.value } : x)))} />
            </label>
          ))}
          <button type="button" className={btn2} disabled={lock} onClick={() => onChange(rows.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <div><button type="button" className={btn2} disabled={lock || (max !== undefined && rows.length >= max)} onClick={() => onChange([...rows, { ...blank }])}>Add</button></div>
    </div>
  )
}

export default function UniReviewPage() {
  const { planId } = useParams<{ planId: string }>()
  const [supabase] = useState(() => createClient())
  const [plan, setPlan] = useState<Row | null>(null)
  const [items, setItems] = useState<Record<string, Row>>({})
  const [drafts, setDrafts] = useState<Record<string, Row>>({})
  const [dirty, setDirty] = useState<Record<string, boolean>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [running, setRunning] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data: p } = await supabase.from('ai_setup_plans').select('id, status, session_id').eq('id', planId).maybeSingle()
    if (!p) { setMsg({ ok: false, text: 'Plan not found.' }); return }
    const { data: rows } = await supabase.from('ai_setup_plan_items').select('*').eq('plan_id', planId)
    const map: Record<string, Row> = {}
    for (const r of (rows ?? []) as Row[]) map[r.stage_key] = r
    setPlan(p); setItems(map)
    setDrafts((prev) => { const nx = { ...prev }; for (const k of Object.keys(map)) if (!(k in nx)) nx[k] = toDraft(k, map[k].payload); return nx })
  }, [supabase, planId])
  useEffect(() => { setMsg(null); setItems({}); setDrafts({}); setDirty({}); setErrors({}); setRunning({}); setPlan(null); void load() }, [load])

  const stages = (UNI_STAGE_ORDER as string[]).filter((x) => items[x])
  const active = stages.filter((x) => items[x].status !== 'skipped')
  const planDone = plan?.status === 'applied'
  const ready = active.length > 0 && active.every((x) => items[x].source === 'confirmed' && !dirty[x])
  const setD = (stage: string, v: Row) => { setDrafts((p) => ({ ...p, [stage]: v })); setDirty((p) => ({ ...p, [stage]: true })) }

  async function confirmSection(stage: string) {
    const parsed = (UNI_STAGE_SCHEMAS as any)[stage].safeParse(prep(stage, drafts[stage]))
    if (!parsed.success) { setErrors((e) => ({ ...e, [stage]: parsed.error.issues.map((i: any) => `${i.path.join('.')} ${i.message}`.trim()).join('; ') })); return }
    setErrors((e) => ({ ...e, [stage]: '' }))
    const { error } = await supabase.from('ai_setup_plan_items').update({ payload: parsed.data, source: 'confirmed', status: 'pending', error: null }).eq('id', items[stage].id)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setDirty((p) => ({ ...p, [stage]: false }))
    await load()
  }
  async function setStatus(stage: string, status: string) {
    await supabase.from('ai_setup_plan_items').update({ status }).eq('id', items[stage].id)
    if (status === 'pending') await supabase.from('ai_setup_plans').update({ status: 'proposed' }).eq('id', planId)
    setMsg(null)
    await load()
  }

  async function approveAndApply() {
    if (!window.confirm(`Approve this plan and apply ${active.length} section(s) to your institution now? Existing records are never deleted or changed.`)) return
    setBusy(true); setMsg(null)
    const { data: { user } } = await supabase.auth.getUser()
    await supabase.from('ai_setup_plans').update({ status: 'approved', approved_by: user?.id ?? null, approved_at: new Date().toISOString() }).eq('id', planId)
    for (const stage of active) {
      const it = items[stage]
      if (it.status === 'applied') continue
      setRunning((r) => ({ ...r, [stage]: 'running' }))
      let res: Row
      try {
        res = await fetch('/api/ai-setup/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ planId, stage, payload: it.payload, dryRun: false }) }).then((r) => r.json())
      } catch { res = { ok: false, error: 'Network error. Check your connection and try again.' } }
      const unresolved = ((res.result?.unresolved ?? []) as Row[]).map((u) => `${u.name ?? u.kind}: ${u.reason}`).join('; ')
      const problem = !res.ok ? String(res.error ?? 'Something went wrong.') : res.verified === false ? `Some items could not be applied. ${unresolved || 'Verification failed.'}`.slice(0, 500) : null
      if (problem) {
        await supabase.from('ai_setup_plan_items').update({ status: 'failed', error: problem }).eq('id', it.id)
        setRunning((r) => ({ ...r, [stage]: 'failed' }))
        setMsg({ ok: false, text: `${UNI_TITLES[stage as keyof typeof UNI_TITLES]} stopped: ${problem} Sections already applied were kept. Fix this section, confirm it again, and press the button to continue.` })
        setBusy(false); await load(); return
      }
      await supabase.from('ai_setup_plan_items').update({ status: 'applied', error: null, applied_ref: res.result ?? null }).eq('id', it.id)
      setRunning((r) => ({ ...r, [stage]: 'done' }))
      window.dispatchEvent(new Event('setupflow:save'))
    }
    await supabase.from('ai_setup_plans').update({ status: 'applied' }).eq('id', planId)
    if (plan?.session_id) await supabase.from('ai_setup_sessions').update({ status: 'applied' }).eq('id', plan.session_id)
    setMsg({ ok: true, text: 'Your institution setup has been applied.' })
    setBusy(false); await load()
  }

  if (!plan) return <p className="text-sm text-ink-muted">{msg ? msg.text : 'Loading...'}</p>

  function editor(stage: string, lock: boolean) {
    const d = drafts[stage]
    if (!d) return null
    if (stage === 'structure') return (
      <div className="flex flex-col gap-4">
        <div><p className="text-xs font-semibold text-ink mb-1">Faculties</p>
          <Rows rows={d.faculties} lock={lock} blank={{ name: '', code: '' }} cols={[{ key: 'name', label: 'Faculty name' }, { key: 'code', label: 'Code (optional)' }]} onChange={(r) => setD(stage, { ...d, faculties: r })} /></div>
        <div><p className="text-xs font-semibold text-ink mb-1">Departments</p>
          <Rows rows={d.departments} lock={lock} blank={{ faculty: '', name: '', code: '' }} cols={[{ key: 'faculty', label: 'Faculty (name or code)' }, { key: 'name', label: 'Department name' }, { key: 'code', label: 'Code (optional)' }]} onChange={(r) => setD(stage, { ...d, departments: r })} /></div>
        <div><p className="text-xs font-semibold text-ink mb-1">Programmes</p>
          <Rows rows={d.programmes} lock={lock} blank={{ department: '', name: '', code: '', degree_type: '', duration_years: '', min_credit_units: '' }}
            cols={[{ key: 'department', label: 'Department (name or code)' }, { key: 'name', label: 'Programme name' }, { key: 'code', label: 'Code' }, { key: 'degree_type', label: 'Degree type' }, { key: 'duration_years', label: 'Years', type: 'number' }, { key: 'min_credit_units', label: 'Min. credit units', type: 'number' }]}
            onChange={(r) => setD(stage, { ...d, programmes: r })} /></div>
        <p className="text-xs text-ink-muted">Anything that already exists is skipped. Codes must be unique within your institution.</p>
      </div>
    )
    if (stage === 'calendar') return (
      <div className="flex flex-col gap-2">
        <label className="text-xs font-medium text-ink-muted">Academic session (for example 2026/2027)
          <input className={field} disabled={lock} value={d.session_name} onChange={(e) => setD(stage, { ...d, session_name: e.target.value })} /></label>
        <Rows rows={d.terms} lock={lock} max={6} blank={{ name: '', start_date: '', end_date: '' }}
          cols={[{ key: 'name', label: 'Semester name' }, { key: 'start_date', label: 'Starts', type: 'date' }, { key: 'end_date', label: 'Ends (required)', type: 'date' }]}
          onChange={(r) => setD(stage, { ...d, terms: r })} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={lock} checked={d.set_current} onChange={(e) => setD(stage, { ...d, set_current: e.target.checked })} /> Make the first semester current if none is set</label>
      </div>
    )
    if (stage === 'campuses') return <CampusEditor d={d} lock={lock} onChange={(v) => setD(stage, v)} />
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xs text-ink-muted">Programme, session and semester must already exist or be created by the sections above. Existing cohorts are skipped.</p>
        <Rows rows={d.cohorts} lock={lock} blank={{ name: '', programme: '', level: '', session: '', term: '' }}
          cols={[{ key: 'name', label: 'Cohort name' }, { key: 'programme', label: 'Programme' }, { key: 'level', label: 'Level' }, { key: 'session', label: 'Session' }, { key: 'term', label: 'Semester' }]}
          onChange={(r) => setD(stage, { ...d, cohorts: r })} />
      </div>
    )
  }

  return (
    <div className="max-w-5xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">Review your institution setup</h1>
        <p className="page-subtitle">Check each section, edit anything that is wrong, and confirm it. Nothing is created until you approve. Existing records are never deleted or changed.</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      <ol className="flex flex-col gap-3">
        {stages.map((stage, i) => {
          const it = items[stage]
          const src = SOURCE[dirty[stage] ? 'suggested' : it.source] ?? SOURCE.suggested
          const applied = it.status === 'applied'
          const skipped = it.status === 'skipped'
          const lock = busy || planDone || applied
          return (
            <li key={stage} className="card p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">{i + 1}. {UNI_TITLES[stage as keyof typeof UNI_TITLES]}</h3>
                <div className="flex items-center gap-2">
                  {applied && <span className="flex items-center gap-1 text-xs text-green-700"><CheckCircle2 size={14} /> Applied</span>}
                  {applied && !busy && <button type="button" className={btn2} onClick={() => setStatus(stage, 'pending')}>Edit</button>}
                  {running[stage] === 'running' && <span className="text-xs text-ink-muted">Applying...</span>}
                  {skipped && <span className="text-xs text-ink-muted">Skipped</span>}
                  <span className={`text-xs rounded-full px-2 py-0.5 ${src.cls}`}>{dirty[stage] ? 'Edited - confirm again' : src.label}</span>
                </div>
              </div>
              {it.status === 'failed' && it.error && <p className="text-xs text-red-700 flex items-start gap-1"><AlertCircle size={14} className="mt-0.5 shrink-0" /> {it.error}</p>}
              {skipped ? <button type="button" className={btn2 + ' w-fit'} disabled={lock} onClick={() => setStatus(stage, 'pending')}>Include this section again</button> : (
                <>
                  {editor(stage, lock)}
                  {errors[stage] && <p className="text-xs text-red-700">{errors[stage]}</p>}
                  {!lock && (
                    <div className="flex gap-2">
                      <button type="button" className={btn} onClick={() => confirmSection(stage)}>Confirm this section</button>
                      <button type="button" className={btn2} onClick={() => setStatus(stage, 'skipped')}>Skip for now</button>
                    </div>
                  )}
                </>
              )}
            </li>
          )
        })}
      </ol>
      {stages.length === 0 && <p className="text-sm text-ink-muted">This plan has no sections yet.</p>}
      {planDone && <SetupProgressPanel refreshKey={1} />}
      {!planDone && stages.length > 0 && (
        <div className="flex items-center gap-3">
          <button type="button" className={btn} disabled={!ready || busy} onClick={approveAndApply}>{busy ? 'Applying...' : 'Approve and apply'}</button>
          {!ready && <span className="text-xs text-ink-muted">Confirm every section you want to include first.</span>}
        </div>
      )}
    </div>
  )
}
