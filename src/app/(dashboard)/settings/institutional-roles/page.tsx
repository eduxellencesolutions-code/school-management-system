'use client'
// FILE: src/app/(dashboard)/settings/institutional-roles/page.tsx
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import MarkReviewedButton from '@/components/setup-flow/MarkReviewedButton'

type Row = Record<string, any>
type Planned = { roleId: string; scopeType: string; facultyId?: string | null; departmentId?: string | null }
const field = 'border border-surface-200 rounded px-2 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-xs font-medium px-3 py-1.5 disabled:opacity-60'
const ghost = 'rounded border border-surface-200 text-xs px-2 py-1 text-ink-muted hover:bg-surface-50 disabled:opacity-60'

export default function InstitutionalRolesPage() {
  const [supabase] = useState(() => createClient())
  const [d, setD] = useState<Row | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [plans, setPlans] = useState<Record<string, Planned[]>>({})
  const [draft, setDraft] = useState<Record<string, Planned>>({})

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_invitation_role_setup')
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setD(data as Row)
    const p: Record<string, Planned[]> = {}
    for (const i of data.invitations ?? []) p[i.id] = i.plan ?? []
    setPlans(p)
  }, [supabase])
  useEffect(() => { load() }, [load])

  async function seed() {
    setBusy(true); setMsg(null)
    const { data, error } = await supabase.rpc('seed_tertiary_roles')
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setMsg({ ok: true, link: true, text: data === 0 ? 'All standard roles already exist.' : `${data} standard role(s) added. Review their permissions on the Roles page.` })
    load()
  }
  async function save(id: string) {
    setBusy(true); setMsg(null)
    const { error } = await supabase.rpc('set_invitation_roles', { p_invitation_id: id, p_roles: plans[id] ?? [] })
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setMsg({ ok: true, text: 'Roles saved. They are applied when the invitation code is used.' }); load()
  }

  if (!d) return <p className="text-sm text-ink-muted">{msg ? msg.text : 'Loading...'}</p>
  const roles: Row[] = d.roles ?? []
  const faculties: Row[] = d.faculties ?? []
  const departments: Row[] = d.departments ?? []
  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? 'Role'
  const scopeName = (p: Planned) => p.scopeType === 'faculty' ? `faculty: ${faculties.find((f) => f.id === p.facultyId)?.name ?? ''}`
    : p.scopeType === 'department' ? `department: ${departments.find((x) => x.id === p.departmentId)?.name ?? ''}` : 'whole institution'

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">Institutional staff roles</h1>
        <p className="page-subtitle">Create invitations on the <Link href="/settings/staff-invitations" className="underline">Staff invitations</Link> page as usual, then choose here which roles each invited person receives and for which faculty or department. Roles are applied when they use their code.</p>
      </div>
      {msg && (
        <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
          {msg.text}{msg.ok && msg.link && <>{' '}<Link href="/roles" className="font-medium underline">Open the Roles page</Link></>}
        </p>
      )}

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-ink">Standard roles</h2>
        <p className="text-sm text-ink-muted">Registrar, Registry Officer, Dean, Head of Department, Examination Officer, Academic Adviser, Senate Approving Authority, Bursar, ICT Administrator, Faculty Officer and Department Officer. Each uses permissions from your existing permission list and can be edited on the <Link href="/roles" className="underline">Roles</Link> page.</p>
        <div><button className={btn} disabled={busy} onClick={seed}>Add standard roles</button> <span className="text-xs text-ink-muted ml-2">{roles.length} role(s) in your institution</span></div>
        <p className="text-xs text-ink-muted">Faculty-scoped and department-scoped roles apply only inside that faculty or department. A Dean or Head of Department needs a scoped assignment, not an institution-wide one.</p>
        <MarkReviewedButton stepKey="roles" />
      </section>

      <section className="card p-5 flex flex-col gap-4">
        <h2 className="text-sm font-semibold text-ink">Pending invitations</h2>
        {(d.invitations as Row[]).length === 0 && <p className="text-sm text-ink-muted">No pending invitations. Create some on the Staff invitations page. A re-issued code starts without roles, so set them again.</p>}
        {(d.invitations as Row[]).map((inv) => {
          const plan = plans[inv.id] ?? []
          const dr: Planned = draft[inv.id] ?? { roleId: '', scopeType: 'org' }
          const setDr = (p: Partial<Planned>) => setDraft({ ...draft, [inv.id]: { ...dr, ...p } })
          return (
            <div key={inv.id} className="border border-surface-200 rounded-lg p-3 flex flex-col gap-2">
              <p className="text-sm font-medium text-ink">{inv.full_name} <span className="text-xs font-normal text-ink-muted">{inv.staff_number} - signs in as {inv.intended_role}</span></p>
              <div className="flex flex-wrap gap-2">
                {plan.length === 0 && <span className="text-xs text-ink-muted">No institutional roles planned</span>}
                {plan.map((p, i) => (
                  <span key={i} className="text-xs rounded-full bg-surface-100 px-2 py-1 text-ink">{roleName(p.roleId)} ({scopeName(p)})
                    <button className="ml-1 text-ink-muted" aria-label="Remove role" onClick={() => setPlans({ ...plans, [inv.id]: plan.filter((_, j) => j !== i) })}>x</button></span>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <select aria-label="Role" className={field} value={dr.roleId} onChange={(e) => setDr({ roleId: e.target.value })}><option value="">Role...</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                <select aria-label="Scope" className={field} value={dr.scopeType} onChange={(e) => setDr({ scopeType: e.target.value, facultyId: null, departmentId: null })}>
                  <option value="org">Whole institution</option><option value="faculty">One faculty</option><option value="department">One department</option></select>
                {dr.scopeType === 'faculty' && <select aria-label="Faculty" className={field} value={dr.facultyId ?? ''} onChange={(e) => setDr({ facultyId: e.target.value })}><option value="">Faculty...</option>{faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>}
                {dr.scopeType === 'department' && <select aria-label="Department" className={field} value={dr.departmentId ?? ''} onChange={(e) => setDr({ departmentId: e.target.value })}><option value="">Department...</option>{departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
                <button className={ghost} disabled={!dr.roleId || (dr.scopeType === 'faculty' && !dr.facultyId) || (dr.scopeType === 'department' && !dr.departmentId)}
                  onClick={() => { setPlans({ ...plans, [inv.id]: [...plan, dr] }); setDraft({ ...draft, [inv.id]: { roleId: '', scopeType: 'org' } }) }}>Add</button>
                <button className={btn} disabled={busy} onClick={() => save(inv.id)}>Save roles</button>
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}
