'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
const REL = ['mother', 'father', 'guardian', 'other']
const blank = { name: '', email: '', phone: '', relationship: 'guardian' }

export default function ParentLinksPage() {
  const supabase = useMemo(() => createClient() as any, [])
  const [data, setData] = useState<Row | null>(null)
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [form, setForm] = useState({ ...blank })
  const [busy, setBusy] = useState(false)
  const [codes, setCodes] = useState<Record<string, string>>({})

  const load = useCallback(async (search: string) => {
    const { data: d, error: e } = await supabase.rpc('list_parent_links', { p_search: search || null })
    if (e) { setError(e.message); return }
    setError(null); setData(d as Row)
  }, [supabase])
  useEffect(() => { void load('') }, [load])

  async function fetchCode(parentId: string) {
    const r = await fetch(`/api/admin/parents/${parentId}/code`)
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { toast.error(j.error ?? 'Could not read the access code.'); return }
    setCodes(c => ({ ...c, [parentId]: j.accessCode }))
  }
  async function newCode(parentId: string) {
    if (!window.confirm('Create a new access code? The old one will stop working.')) return
    const r = await fetch(`/api/admin/parents/${parentId}/regenerate`, { method: 'POST' })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { toast.error(j.error ?? 'Could not create a new code.'); return }
    setCodes(c => ({ ...c, [parentId]: j.newCode }))
  }
  async function link(learnerId: string, f: { name: string; email: string; phone: string; relationship: string }) {
    setBusy(true)
    try {
      const r = await fetch('/api/parents/link', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ learnerId, parentFullName: f.name.trim(), parentEmail: f.email.trim() || null, parentPhone: f.phone.trim() || null }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.parentId) { toast.error(j.error ?? 'The parent could not be linked.'); return false }
      if (f.relationship) await supabase.rpc('set_parent_relationship', { p_parent_id: j.parentId, p_learner_id: learnerId, p_relationship: f.relationship })
      await fetchCode(j.parentId)
      toast.success('Parent linked. Give them the access code shown below.')
      return true
    } finally { setBusy(false) }
  }
  async function add(learnerId: string) {
    if (!form.name.trim() || (!form.email.trim() && !form.phone.trim())) { toast.error('Enter the name and an email or phone number.'); return }
    if (await link(learnerId, form)) { setOpen(null); setForm({ ...blank }); void load(q) }
  }
  async function complete(learnerId: string, p: Row) {
    if (await link(learnerId, { name: p.name ?? '', email: p.email ?? '', phone: p.phone ?? '', relationship: p.relationship ?? '' })) void load(q)
  }
  async function remove(parentId: string, learnerId: string) {
    if (!window.confirm('Remove this parent from the student? They will stop seeing this student\'s records and documents.')) return
    const { error: e } = await supabase.rpc('unlink_parent_learner', { p_parent_id: parentId, p_learner_id: learnerId })
    if (e) toast.error(e.message); else { toast.success('Link removed'); void load(q) }
  }

  const s = data?.summary
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title mb-1">Parent links</h1>
        <p className="page-subtitle">Link each student to their parent or guardian. A linked parent signs in at /access with a code and sees only that student&apos;s records and the documents you release to them.</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {s && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-center text-xs">
          {[['Active students', s.learners], ['Without a parent', s.without_parent], ['Linked parents', s.parents], ['Sign-in not set up', s.setup_incomplete]].map(([k, v]) => (
            <div key={String(k)} className="rounded border border-surface-200 p-2"><div className="text-base font-semibold">{String(v)}</div><div className="text-ink-muted">{String(k)}</div></div>))}
        </div>)}
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void load(q) }}>
        <input className="input input-sm flex-1" placeholder="Search a student by name or admission number (empty shows students without a parent)" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn-primary btn-sm btn" type="submit">Search</button>
      </form>
      <div className="card divide-y divide-surface-100">
        {(data?.learners ?? []).length === 0 && <p className="p-4 text-sm text-ink-muted">No students found.</p>}
        {(data?.learners ?? []).map((l: Row) => (
          <div key={l.learner_id} className="p-3 flex flex-col gap-2">
            <p className="text-sm font-medium">{l.name} <span className="text-xs font-normal text-ink-muted">{l.admission_number}</span></p>
            {(l.parents as Row[]).length === 0 && <p className="text-xs text-amber-700">No parent linked yet.</p>}
            {(l.parents as Row[]).map(p => (
              <div key={p.parent_id} className="text-xs flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{p.name} ({p.relationship ?? 'relationship not set'}) {p.email ?? ''} {p.phone ?? ''}{' '}
                    {!p.setup_complete ? <span className="text-amber-700">- sign-in not set up</span> : !p.code_active ? <span className="text-amber-700">- code disabled</span> : <span className="text-green-700">- sign-in ready</span>}</span>
                  <span className="flex gap-3">
                    {!p.setup_complete && <button className="underline" disabled={busy} onClick={() => void complete(l.learner_id, p)}>Complete setup</button>}
                    {p.setup_complete && <button className="underline" onClick={() => void fetchCode(p.parent_id)}>Show code</button>}
                    {p.setup_complete && <button className="underline" onClick={() => void newCode(p.parent_id)}>New code</button>}
                    <button className="text-red-600 hover:underline" onClick={() => void remove(p.parent_id, l.learner_id)}>Remove</button>
                  </span>
                </div>
                {codes[p.parent_id] && <p className="rounded bg-green-50 text-green-800 px-2 py-1">Access code: <span className="font-mono font-semibold tracking-widest">{codes[p.parent_id]}</span>. The parent enters it at /access.</p>}
              </div>))}
            {open === l.learner_id ? (
              <div className="grid gap-2 md:grid-cols-5 items-end">
                <input className="input input-sm" placeholder="Full name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                <input className="input input-sm" placeholder="Email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                <input className="input input-sm" placeholder="Phone" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                <select className="input input-sm" value={form.relationship} onChange={e => setForm({ ...form, relationship: e.target.value })}>{REL.map(r => <option key={r} value={r}>{r}</option>)}</select>
                <span className="flex gap-2"><button disabled={busy} className="btn-primary btn-sm btn" onClick={() => void add(l.learner_id)}>Link</button><button className="btn-secondary btn-sm btn" onClick={() => setOpen(null)}>Cancel</button></span>
              </div>
            ) : <div><button className="btn-secondary btn-sm btn" onClick={() => { setOpen(l.learner_id); setForm({ ...blank }) }}>Add parent</button></div>}
          </div>))}
      </div>
    </div>
  )
}
