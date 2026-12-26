'use client'
// FILE: src/app/(dashboard)/settings/result-approval/page.tsx
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
type StageDraft = { label: string; permission: string; scope: string; adminOverride: boolean; distinct: boolean }
const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'
const ghost = 'rounded border border-surface-200 text-xs px-2 py-1 text-ink-muted hover:bg-surface-50 disabled:opacity-60'
const slug = (s: string, i: number) => (s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || `stage_${i + 1}`)

export default function ResultApprovalPage() {
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [makeDefault, setMakeDefault] = useState(false)
  const [stages, setStages] = useState<StageDraft[]>([{ label: '', permission: '', scope: '', adminOverride: false, distinct: true }])

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_approval_setup')
    if (error) setMsg({ ok: false, text: error.message }); else setD(data as Row)
  }, [supabase])
  useEffect(() => { load() }, [load])

  if (!d) return <p className="text-sm text-ink-muted">{msg ? msg.text : 'Loading...'}</p>
  const perms: string[] = d.known_permissions ?? []
  const scopes: string[] = d.known_scopes ?? []
  const setStage = (i: number, patch: Partial<StageDraft>) => setStages(stages.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const move = (i: number, dir: number) => {
    const j = i + dir
    if (j < 0 || j >= stages.length) return
    const n = [...stages]; [n[i], n[j]] = [n[j], n[i]]; setStages(n)
  }

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    const { error } = await supabase.rpc('create_approval_workflow', {
      p_name: name, p_make_default: makeDefault,
      p_stages: stages.map((s, i) => ({ position: i + 1, stage_key: slug(s.label, i), label_en: s.label, required_permission: s.permission || null,
        scope_level: s.scope || null, allow_admin_override: s.adminOverride, require_distinct_actor: s.distinct })),
    })
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setMsg({ ok: true, text: 'Workflow created.' }); setName(''); setMakeDefault(false)
    setStages([{ label: '', permission: '', scope: '', adminOverride: false, distinct: true }]); load()
  }

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">Result approval workflow</h1>
        <p className="page-subtitle">The chain of officers who review and approve course results before they are published. Results in progress keep the workflow they started under.</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      <p className="text-sm text-ink-muted">Submission and final-approval deadlines are set per term on the <Link href="/settings/academic-periods" className="underline">Academic periods</Link> page and are enforced when a result is submitted or finally approved.</p>

      {(d.workflows ?? []).length === 0 && <p className="text-sm text-ink-muted">No workflow exists yet. Create one below.</p>}
      {(d.workflows as Row[]).map((w) => (
        <section key={w.id} className="card p-5 flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-ink">{w.name} {w.is_default && <span className="text-xs font-normal text-green-700">Default</span>} <span className="text-xs font-normal text-ink-muted">{w.in_use} submission(s) use it</span></h2>
          <ol className="flex flex-col gap-1">
            {(w.stages as Row[]).map((s) => (
              <li key={s.id} className="text-sm text-ink flex flex-wrap gap-x-3">
                <span className="font-medium">{s.position}. {s.label_en}</span>
                <span className="text-ink-muted">needs {s.required_permission ?? 'no permission'}{s.scope_level ? `, scope ${s.scope_level}` : ''}</span>
                {s.allow_admin_override && <span className="text-xs text-ink-muted">admin override allowed</span>}
                {s.require_distinct_actor && <span className="text-xs text-ink-muted">different officer required</span>}
                {s.eligible_users === 0 && <span className="text-xs text-red-700">No user currently holds this permission</span>}
              </li>
            ))}
          </ol>
        </section>
      ))}

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Create a workflow</h2>
        <p className="text-xs text-ink-muted">For example: Lecturer submission, Head of Department review, Faculty review, Registry, Senate. Permission and scope choices come from the stages already in use at your institution.</p>
        <form onSubmit={create} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="text-xs font-medium text-ink-muted md:col-span-2">Workflow name<input className={field} value={name} onChange={(e) => setName(e.target.value)} required /></label>
            <label className="text-sm text-ink flex items-end gap-2 pb-1.5"><input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} /> Make this the default</label>
          </div>
          {stages.map((s, i) => (
            <div key={i} className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end border-t border-surface-100 pt-3">
              <label className="text-xs text-ink-muted md:col-span-2">Stage {i + 1} name<input className={field} value={s.label} onChange={(e) => setStage(i, { label: e.target.value })} required /></label>
              <label className="text-xs text-ink-muted">Permission required
                <select className={field} value={s.permission} onChange={(e) => setStage(i, { permission: e.target.value })} required><option value="">Select...</option>{perms.map((p) => <option key={p} value={p}>{p}</option>)}</select>
              </label>
              <label className="text-xs text-ink-muted">Scope
                <select className={field} value={s.scope} onChange={(e) => setStage(i, { scope: e.target.value })}><option value="">Not set</option>{scopes.map((p) => <option key={p} value={p}>{p}</option>)}</select>
              </label>
              <div className="flex flex-col gap-1 text-xs text-ink">
                <label className="flex items-center gap-1"><input type="checkbox" checked={s.adminOverride} onChange={(e) => setStage(i, { adminOverride: e.target.checked })} /> Admin override</label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={s.distinct} onChange={(e) => setStage(i, { distinct: e.target.checked })} /> Different officer</label>
              </div>
              <div className="flex gap-1">
                <button type="button" className={ghost} onClick={() => move(i, -1)} aria-label="Move up">Up</button>
                <button type="button" className={ghost} onClick={() => move(i, 1)} aria-label="Move down">Down</button>
                <button type="button" className={ghost} disabled={stages.length === 1} onClick={() => setStages(stages.filter((_, j) => j !== i))}>Remove</button>
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" className={ghost} onClick={() => setStages([...stages, { label: '', permission: '', scope: '', adminOverride: false, distinct: true }])}>Add a stage</button>
            <button className={btn} disabled={busy}>Create workflow</button>
          </div>
        </form>
      </section>
    </div>
  )
}
