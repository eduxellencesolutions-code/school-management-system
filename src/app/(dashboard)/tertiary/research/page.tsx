'use client'
// FILE: src/app/(dashboard)/tertiary/research/page.tsx
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'
const ghost = 'rounded border border-surface-200 text-xs px-2 py-1 text-ink-muted hover:bg-surface-50 disabled:opacity-60'
const STATUS: Record<string, string> = { pending: 'Pending', submitted: 'Submitted', approved: 'Approved', returned: 'Returned', waived: 'Waived' }

export default function ResearchPage() {
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [open, setOpen] = useState({ student: '', title: '' })
  const [tpl, setTpl] = useState({ q: '', key: '', label: '', seq: '1', required: true, months: '' })
  const [sup, setSup] = useState<Record<string, { user: string; role: string; reason: string }>>({})

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_research_overview')
    if (error) setMsg({ ok: false, text: error.message }); else setD(data as Row)
  }, [supabase])
  useEffect(() => { load() }, [load])

  async function run(fn: string, args: Row, ok: string) {
    setBusy(true); setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return false }
    setMsg({ ok: true, text: ok }); await load(); return true
  }

  if (!d) return <p className="text-sm text-ink-muted">{msg ? msg.text : 'Loading...'}</p>
  const mgr: boolean = d.is_manager
  const quals: Row[] = d.qualifications ?? []
  const people: Row[] = d.people ?? []
  const qLabel = (id: string) => quals.find((q) => q.id === id)?.label ?? id

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">Postgraduate research</h1>
        <p className="page-subtitle">Supervision and milestones for research and mixed programmes. These students progress through milestones instead of ordinary semester course registration.</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}

      {mgr && (
        <section className="card p-5 flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink">Milestone templates</h2>
          <p className="text-xs text-ink-muted">Templates belong to a research or mixed qualification type. Changing a template affects only research records opened afterwards.</p>
          {quals.length === 0 ? <p className="text-sm text-ink-muted">No research qualification types yet. Set the progression of a qualification to Research or Coursework and research on the Structure page.</p> : (
            <>
              {(d.templates as Row[]).map((t) => <p key={t.id} className="text-sm text-ink">{qLabel(t.qualification_type_id)}: {t.sequence}. {t.label} {t.is_required ? '' : '(optional)'} {t.expected_after_months != null ? `- expected after ${t.expected_after_months} months` : ''}</p>)}
              <form className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end" onSubmit={async (e) => { e.preventDefault(); const ok = await run('upsert_milestone_template', {
                p_id: null, p_qualification_type_id: tpl.q, p_key: tpl.key, p_label: tpl.label, p_sequence: Number(tpl.seq), p_is_required: tpl.required,
                p_expected_after_months: tpl.months ? Number(tpl.months) : null, p_is_active: true }, 'Milestone template added.'); if (ok) setTpl({ ...tpl, key: '', label: '', seq: String(Number(tpl.seq) + 1), months: '' }) }}>
                <label className="text-xs text-ink-muted">Qualification<select className={field} value={tpl.q} onChange={(e) => setTpl({ ...tpl, q: e.target.value })} required><option value="">Select...</option>{quals.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}</select></label>
                <label className="text-xs text-ink-muted">Milestone<input className={field} value={tpl.label} onChange={(e) => setTpl({ ...tpl, label: e.target.value })} required /></label>
                <label className="text-xs text-ink-muted">Key<input className={field} value={tpl.key} pattern="[a-z][a-z0-9_]{1,39}" onChange={(e) => setTpl({ ...tpl, key: e.target.value })} required /></label>
                <label className="text-xs text-ink-muted">Order<input type="number" min={1} className={field} value={tpl.seq} onChange={(e) => setTpl({ ...tpl, seq: e.target.value })} required /></label>
                <label className="text-xs text-ink-muted">Due after (months)<input type="number" min={0} className={field} value={tpl.months} onChange={(e) => setTpl({ ...tpl, months: e.target.value })} /></label>
                <div className="flex items-center gap-2"><label className="text-xs text-ink flex items-center gap-1"><input type="checkbox" checked={tpl.required} onChange={(e) => setTpl({ ...tpl, required: e.target.checked })} /> Required</label><button className={btn} disabled={busy}>Add</button></div>
              </form>
            </>
          )}
        </section>
      )}

      {mgr && (
        <section className="card p-5 flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink">Open a research record</h2>
          {(d.eligible as Row[]).length === 0 ? <p className="text-sm text-ink-muted">No eligible students. A student qualifies when their programme has a research or mixed qualification type and no research record yet.</p> : (
            <form className="grid grid-cols-1 md:grid-cols-3 gap-2 items-end" onSubmit={async (e) => { e.preventDefault(); const ok = await run('open_research_record', { p_student_record_id: open.student, p_title: open.title }, 'Research record opened with its milestones.'); if (ok) setOpen({ student: '', title: '' }) }}>
              <label className="text-xs text-ink-muted">Student<select className={field} value={open.student} onChange={(e) => setOpen({ ...open, student: e.target.value })} required><option value="">Select...</option>{(d.eligible as Row[]).map((s) => <option key={s.id} value={s.id}>{s.name} - {s.programme}</option>)}</select></label>
              <label className="text-xs text-ink-muted">Working title (optional)<input className={field} value={open.title} onChange={(e) => setOpen({ ...open, title: e.target.value })} /></label>
              <button className={btn} disabled={busy}>Open record</button>
            </form>
          )}
        </section>
      )}

      {(d.records as Row[]).length === 0 && <p className="text-sm text-ink-muted">No research records yet.</p>}
      {(d.records as Row[]).map((r) => {
        const s = sup[r.id] ?? { user: '', role: 'supervisor', reason: '' }
        const setS = (p: Partial<typeof s>) => setSup({ ...sup, [r.id]: { ...s, ...p } })
        const closed = ['completed', 'withdrawn'].includes(r.status)
        const mySup = (r.supervisions as Row[]).some((x) => x.user_id === d.me)
        return (
          <section key={r.id} className="card p-5 flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">{r.student} <span className="text-xs font-normal text-ink-muted">{r.programme} - {r.status}</span></h2>
              {r.title && <p className="text-sm text-ink-muted">{r.title}</p>}
              <p className="text-xs text-ink-muted mt-1">Supervision: {(r.supervisions as Row[]).length === 0 ? 'none assigned' : (r.supervisions as Row[]).map((x) => `${x.name} (${x.role === 'supervisor' ? 'supervisor' : 'co-supervisor'})`).join(', ')}</p>
            </div>
            {mgr && !closed && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
                <select aria-label="Staff member" className={field} value={s.user} onChange={(e) => setS({ user: e.target.value })}><option value="">Staff member...</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <select aria-label="Role" className={field} value={s.role} onChange={(e) => setS({ role: e.target.value })}><option value="supervisor">Supervisor</option><option value="co_supervisor">Co-supervisor</option></select>
                <input aria-label="Reason when replacing a supervisor" className={field} placeholder="Reason (needed to replace)" value={s.reason} onChange={(e) => setS({ reason: e.target.value })} />
                <button className={ghost} disabled={busy || !s.user} onClick={() => run('assign_supervisor', { p_research_id: r.id, p_user_id: s.user, p_role: s.role, p_reason: s.reason || null }, 'Supervision saved.')}>Assign</button>
              </div>
            )}
            <ol className="flex flex-col gap-2">
              {(r.milestones as Row[]).map((m) => {
                const canAct = !closed && (mgr || mySup)
                const note = notes[m.id] ?? ''
                const act = (status: string, ok: string) => run('record_milestone', { p_milestone_id: m.id, p_status: status, p_note: note || null }, ok).then((v) => { if (v) setNotes({ ...notes, [m.id]: '' }) })
                return (
                  <li key={m.id} className="border border-surface-200 rounded-lg p-3 flex flex-col gap-2">
                    <p className="text-sm text-ink"><span className="font-medium">{m.sequence}. {m.label}</span> <span className="text-xs text-ink-muted">{STATUS[m.status]}{m.is_required ? '' : ', optional'}{m.due_date ? `, due ${m.due_date}` : ''}</span></p>
                    {m.note && <p className="text-xs text-ink-muted">Note: {m.note}</p>}
                    {canAct && (
                      <div className="flex flex-wrap gap-2 items-center">
                        <input aria-label={`Note for ${m.label}`} className="border border-surface-200 rounded px-2 py-1 text-xs bg-white flex-1 min-w-[12rem]" placeholder="Note (required to return or waive)" value={note} onChange={(e) => setNotes({ ...notes, [m.id]: e.target.value })} />
                        {['pending', 'returned'].includes(m.status) && <button className={ghost} disabled={busy} onClick={() => act('submitted', 'Milestone submitted.')}>Mark submitted</button>}
                        {m.status === 'submitted' && <button className={ghost} disabled={busy} onClick={() => act('approved', 'Milestone approved.')}>Approve</button>}
                        {m.status === 'submitted' && <button className={ghost} disabled={busy || !note} onClick={() => act('returned', 'Milestone returned.')}>Return</button>}
                        {mgr && m.status !== 'waived' && <button className={ghost} disabled={busy || !note} onClick={() => act('waived', 'Milestone waived.')}>Waive</button>}
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
            {mgr && !closed && <div><button className={btn} disabled={busy} onClick={() => run('complete_research_record', { p_research_id: r.id, p_note: null }, 'Research record completed.')}>Mark research complete</button></div>}
          </section>
        )
      })}
    </div>
  )
}
