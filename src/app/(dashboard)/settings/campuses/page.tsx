import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import {
  saveCampusAction,
  setCampusActiveAction,
  setCampusModeAction,
  assignClassesAction,
  setCampusPolicyAction,
  setCampusTermAction,
  requestOverrideAction,
  decideOverrideAction,
  revokeOverrideAction,
  transferStudentAction,
  setCampusOfferingAction,
} from './actions'

export const dynamic = 'force-dynamic'

function Fields({ c }: { c?: any }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <input name="name" required placeholder="Campus name" defaultValue={c?.name ?? ''} className="input input-sm" />
      <input name="code" required maxLength={12} placeholder="Short code, e.g. AZR" defaultValue={c?.code ?? ''} className="input input-sm" />
      <input name="city" placeholder="City or town" defaultValue={c?.city ?? ''} className="input input-sm" />
      <input name="country" placeholder="Country" defaultValue={c?.country ?? ''} className="input input-sm" />
      <input name="address" placeholder="Address" defaultValue={c?.address ?? ''} className="input input-sm sm:col-span-2" />
      <input name="phone" placeholder="Phone" defaultValue={c?.phone ?? ''} className="input input-sm" />
      <input name="email" type="email" placeholder="Email" defaultValue={c?.email ?? ''} className="input input-sm" />
      <input name="timezone" placeholder="Time zone" defaultValue={c?.timezone ?? 'Africa/Lagos'} className="input input-sm" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_main" defaultChecked={!!c?.is_main} /> Main (headquarters) campus</label>
    </div>
  )
}

export default async function CampusesPage({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const sp = await searchParams
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: me } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!me?.organization_id || me.role !== 'admin') redirect('/settings')
  const orgId = me.organization_id as string

  const [{ data: org }, { data: rows }, unL, unG, { data: unassigned }] = await Promise.all([
    supabase.from('organizations').select('name, campus_mode, type').eq('id', orgId).maybeSingle(),
    supabase.from('campuses').select('id, name, code, city, country, address, phone, email, timezone, is_main, is_active, current_term_id').eq('organization_id', orgId).is('archived_at', null).order('is_main', { ascending: false }).order('name'),
    supabase.from('learners').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('campus_id', null),
    supabase.from('groups').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('campus_id', null),
    supabase.from('groups').select('id, name, arm').eq('organization_id', orgId).eq('is_active', true).is('campus_id', null).order('name'),
  ])
  const campuses: any[] = rows ?? []
  const counts = new Map<string, { students: number; classes: number }>()
  await Promise.all(campuses.map(async (c: any) => {
    const [l, g] = await Promise.all([
      supabase.from('learners').select('id', { count: 'exact', head: true }).eq('campus_id', c.id),
      supabase.from('groups').select('id', { count: 'exact', head: true }).eq('campus_id', c.id),
    ])
    counts.set(c.id, { students: l.count ?? 0, classes: g.count ?? 0 })
  }))
  const multi = org?.campus_mode === 'multi'
  const isUni = org?.type === 'university'
  const active = campuses.filter((c) => c.is_active).length

  const [{ data: pol }, { data: campusTerms }, { data: ovr }] = await Promise.all([
    supabase.from('campus_policies').select('policy_key, policy_value').eq('organization_id', orgId),
    supabase.from('terms').select('id, name, campus_id, session:academic_sessions(name)').eq('organization_id', orgId).not('campus_id', 'is', null).order('start_date', { ascending: false }),
    supabase.from('campus_setting_overrides').select('id, campus_id, setting_key, campus_value, institutional_value, reason, effective_from, status, decision_note').eq('organization_id', orgId).order('requested_at', { ascending: false }).limit(50),
  ])
  const policy = new Map<string, string>(((pol ?? []) as any[]).map((p) => [p.policy_key, p.policy_value]))
  const campusCalendars = multi && (policy.get('calendar') ?? 'shared') === 'campus'
  const campusName = new Map<string, string>(campuses.map((c) => [c.id, c.name]))
  const sessionOf = (t: any) => (Array.isArray(t.session) ? t.session[0]?.name : t.session?.name) ?? ''
  const POLICIES: [string, string][] = [['calendar', 'Academic calendar'], ['grading', 'Grading and assessment'], ['curriculum', 'Curriculum'], ['admissions', 'Admissions'], ['fees', 'Fees']]
  const SETTINGS: [string, string][] = [['grading', 'Grading scale'], ['assessment', 'Assessment template'], ['promotion', 'Promotion rules'], ['result_publication', 'Result publication'], ['curriculum', 'Curriculum'], ['admissions', 'Admissions'], ['fees', 'Fees']]
  const showVal = (v: any) => String(v?.value ?? (v ? JSON.stringify(v) : '-'))

  const [{ data: classOptions }, { data: transfers }] = await Promise.all([
    supabase.from('groups').select('id, name, arm, campus_id').eq('organization_id', orgId).eq('is_active', true).not('campus_id', 'is', null).order('name'),
    supabase.from('campus_transfers').select('id, from_campus, to_campus, reason, transferred_at, learner:learners(first_name, last_name, admission_number)').eq('organization_id', orgId).order('transferred_at', { ascending: false }).limit(15),
  ])

  const none: any = { data: [] }
  const [{ data: facs }, { data: deps }, { data: progs }, { data: cf }, { data: cd }, { data: cp }] = await Promise.all(isUni ? [
    supabase.from('faculties').select('id, name').eq('organization_id', orgId).order('name'),
    supabase.from('departments').select('id, name').eq('organization_id', orgId).order('name'),
    supabase.from('programmes').select('id, name').eq('organization_id', orgId).order('name'),
    supabase.from('campus_faculties').select('campus_id, faculty_id').eq('organization_id', orgId),
    supabase.from('campus_departments').select('campus_id, department_id').eq('organization_id', orgId),
    supabase.from('campus_programmes').select('campus_id, programme_id').eq('organization_id', orgId),
  ] : [none, none, none, none, none, none])

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/settings" className="text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Settings</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">Campuses</span>
      </div>
      <div>
        <h1 className="page-title">Campuses</h1>
        <p className="page-subtitle">{multi ? 'Your institution operates multiple campuses under one identity.' : 'Your institution currently operates from one campus. You can add campuses at any time.'}</p>
        {sp.err && <p className="mt-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{sp.err}</p>}
        {sp.ok && <p className="mt-2 rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</p>}
      </div>

      <div className="card p-5 flex flex-col gap-2">
        <h2 className="font-semibold text-sm text-ink">Operating mode</h2>
        <p className="text-sm text-ink-muted">{multi ? 'Multiple campuses: campus-level scope applies to staff roles and records.' : 'Single campus: everything works as it does today. Add at least two campuses to switch to multiple-campus operation.'}</p>
        <form action={setCampusModeAction}>
          <input type="hidden" name="mode" value={multi ? 'single' : 'multi'} />
          <button type="submit" className="btn-secondary btn-sm btn" disabled={!multi && active < 2}>{multi ? 'Return to a single campus' : 'Switch to multiple campuses'}</button>
        </form>
      </div>

      <div className="flex flex-col gap-3">
        {campuses.map((c) => {
          const n = counts.get(c.id) ?? { students: 0, classes: 0 }
          return (
            <div key={c.id} className="card p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">{c.name} <span className="text-ink-faint font-normal">({c.code ?? 'no code'})</span>{c.is_main && <span className="badge badge-green text-[10px] ml-2">Main</span>}{!c.is_active && <span className="badge text-[10px] ml-2">Inactive</span>}</h3>
                <form action={setCampusActiveAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="active" value={c.is_active ? 'false' : 'true'} />
                  <button type="submit" className="text-xs text-brand-600 hover:underline">{c.is_active ? 'Deactivate' : 'Reactivate'}</button>
                </form>
              </div>
              <p className="text-xs text-ink-muted">{[c.city, c.country].filter(Boolean).join(', ') || 'No location yet'} | {n.students} student(s), {n.classes} class(es)</p>
              {campusCalendars && (() => {
                const terms = ((campusTerms ?? []) as any[]).filter((t) => t.campus_id === c.id)
                const cur = terms.find((t) => t.id === c.current_term_id)
                return terms.length === 0 ? (
                  <p className="text-xs text-amber-700">No campus calendar yet. On the Academic periods page, create a session for this campus.</p>
                ) : (
                  <form action={setCampusTermAction} className="flex flex-wrap items-end gap-2 border-t border-surface-100 pt-2">
                    <input type="hidden" name="campus_id" value={c.id} />
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-ink-faint">Current term{cur ? `: ${sessionOf(cur)} ${cur.name}` : ' (not set)'}</label>
                      <select name="term_id" defaultValue={c.current_term_id ?? ''} className="input input-sm">
                        <option value="">None</option>
                        {terms.map((t) => <option key={t.id} value={t.id}>{sessionOf(t)} {t.name}</option>)}
                      </select>
                    </div>
                    <input name="reason" placeholder="Reason (needed while the current term is still open)" className="input input-sm flex-1 min-w-[14rem]" />
                    <button type="submit" className="btn-secondary btn-sm btn">Set current term</button>
                  </form>
                )
              })()}
              <details>
                <summary className="cursor-pointer text-xs text-brand-600">Edit details</summary>
                <form action={saveCampusAction} className="mt-2 flex flex-col gap-2">
                  <Fields c={c} />
                  <div><button type="submit" className="btn-primary btn-sm btn">Save changes</button></div>
                </form>
              </details>
            </div>
          )
        })}
        {campuses.length === 0 && <p className="text-sm text-ink-faint text-center py-6">No campuses have been added yet.</p>}
      </div>

      {multi && ((unL.count ?? 0) > 0 || (unG.count ?? 0) > 0) && (
        <p className="text-xs text-amber-700">{unL.count ?? 0} student(s) and {unG.count ?? 0} class(es) are not assigned to a campus yet. Until they are assigned, only institution-wide administrators can see them.</p>
      )}

      {campuses.length > 0 && (unassigned ?? []).length > 0 && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">Assign classes to a campus</h2>
          <form action={assignClassesAction} className="flex flex-col gap-2">
            <select name="campus_id" required className="input input-sm max-w-xs" defaultValue="">
              <option value="" disabled>Choose a campus</option>
              {campuses.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="grid sm:grid-cols-3 gap-1 text-sm">
              {(unassigned ?? []).map((g: any) => (
                <label key={g.id} className="flex items-center gap-2"><input type="checkbox" name="group_id" value={g.id} /> {g.name}{g.arm ? ` ${g.arm}` : ''}</label>
              ))}
            </div>
            <input name="reason" placeholder="Note (optional)" className="input input-sm max-w-md" />
            <div><button type="submit" className="btn-primary btn-sm btn">Assign selected classes</button></div>
          </form>
          <p className="text-xs text-ink-muted">Students in these classes move to the campus with them. Every move is recorded.</p>
        </div>
      )}

      {multi && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">What each campus decides</h2>
          <p className="text-xs text-ink-muted">Shared means one institution-wide rule. Campus decides means each campus may set its own, and the change is recorded.</p>
          {POLICIES.map(([k, label]) => (
            <form key={k} action={setCampusPolicyAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="key" value={k} />
              <span className="text-sm w-48">{label}</span>
              <select name="value" defaultValue={policy.get(k) ?? 'shared'} className="input input-sm max-w-[12rem]">
                <option value="shared">Shared by all campuses</option>
                <option value="campus">Each campus decides</option>
              </select>
              <button type="submit" className="btn-secondary btn-sm btn">Save</button>
            </form>
          ))}
        </div>
      )}

      {multi && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">Campus overrides</h2>
          {((ovr ?? []) as any[]).length === 0 && <p className="text-xs text-ink-faint">No overrides recorded yet.</p>}
          {((ovr ?? []) as any[]).map((o) => (
            <div key={o.id} className="rounded border border-surface-200 p-3 text-sm flex flex-col gap-1">
              <p><strong>{campusName.get(o.campus_id) ?? 'Campus'}</strong>: {SETTINGS.find(([k]) => k === o.setting_key)?.[1] ?? o.setting_key} from {o.effective_from} <span className="badge text-[10px] ml-1">{o.status}</span></p>
              <p className="text-xs text-ink-muted">Institution: {showVal(o.institutional_value)} | Campus: {showVal(o.campus_value)} | Reason: {o.reason}{o.decision_note ? ` | Note: ${o.decision_note}` : ''}</p>
              {o.status === 'pending' && (
                <div className="flex gap-2">
                  <form action={decideOverrideAction}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="approve" value="true" /><button type="submit" className="btn-primary btn-sm btn">Approve</button></form>
                  <form action={decideOverrideAction} className="flex gap-2"><input type="hidden" name="id" value={o.id} /><input type="hidden" name="approve" value="false" /><input name="note" placeholder="Reason for rejecting" className="input input-sm" /><button type="submit" className="btn-secondary btn-sm btn">Reject</button></form>
                </div>
              )}
              {o.status === 'approved' && (
                <form action={revokeOverrideAction} className="flex gap-2"><input type="hidden" name="id" value={o.id} /><input name="reason" required placeholder="Reason for revoking" className="input input-sm" /><button type="submit" className="btn-secondary btn-sm btn">Revoke</button></form>
              )}
            </div>
          ))}
          <form action={requestOverrideAction} className="grid gap-2 sm:grid-cols-2 border-t border-surface-100 pt-3">
            <select name="campus_id" required defaultValue="" className="input input-sm"><option value="" disabled>Campus</option>{campuses.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select name="setting_key" required defaultValue="" className="input input-sm"><option value="" disabled>What changes</option>{SETTINGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <input name="original" placeholder="Institution setting today (optional)" className="input input-sm" />
            <input name="value" placeholder="Campus setting (text; not used for Promotion)" className="input input-sm" />
            <input name="min_average" type="number" min="0" max="100" placeholder="Promotion only: minimum average %" className="input input-sm" />
            <input name="max_failed_subjects" type="number" min="0" placeholder="Promotion only: max failed subjects" className="input input-sm" />
            <input name="min_attendance" type="number" min="0" max="100" placeholder="Promotion only: minimum attendance %" className="input input-sm" />
            <input name="reason" required placeholder="Reason" className="input input-sm sm:col-span-2" />
            <input name="effective_from" type="date" required className="input input-sm max-w-[12rem]" />
            <div className="sm:col-span-2"><button type="submit" className="btn-primary btn-sm btn">Record override</button></div>
          </form>
          <p className="text-xs text-ink-muted">As the institution-wide administrator your overrides are approved at once. Requests from campus staff wait here for your decision.</p>
        </div>
      )}

      {multi && isUni && campuses.some((c) => c.is_active) && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">What each campus offers</h2>
          <p className="text-xs text-ink-muted">Choose the faculties, departments and programmes taught on each campus. Adding a programme also adds its department and faculty.</p>
          {campuses.filter((c) => c.is_active).map((c) => (
            <details key={c.id} className="rounded border border-surface-200 p-3">
              <summary className="cursor-pointer text-sm font-medium">{c.name}</summary>
              {([['faculties', 'Faculties', facs, cf, 'faculty_id'], ['departments', 'Departments', deps, cd, 'department_id'], ['programmes', 'Programmes', progs, cp, 'programme_id']] as [string, string, any[] | null, any[] | null, string][]).map(([kind, label, items, links, col]) => (
                <form key={kind} action={setCampusOfferingAction} className="mt-3 flex flex-col gap-1">
                  <input type="hidden" name="campus_id" value={c.id} /><input type="hidden" name="kind" value={kind} />
                  <p className="text-xs font-semibold">{label}</p>
                  <div className="grid sm:grid-cols-2 gap-1 text-sm">
                    {(items ?? []).map((it: any) => (
                      <label key={it.id} className="flex items-center gap-2"><input type="checkbox" name="item" value={it.id} defaultChecked={(links ?? []).some((l: any) => l.campus_id === c.id && l[col] === it.id)} /> {it.name}</label>
                    ))}
                  </div>
                  <div><button type="submit" className="btn-secondary btn-sm btn">Save {label.toLowerCase()}</button></div>
                </form>
              ))}
            </details>
          ))}
        </div>
      )}

      {multi && (
        <div className="card p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-sm text-ink">Transfer a student to another campus</h2>
          <form action={transferStudentAction} className="grid gap-2 sm:grid-cols-2">
            <input name="admission" required placeholder="Admission or matric number" className="input input-sm" />
            <select name="to_group" required defaultValue="" className="input input-sm">
              <option value="" disabled>Class or cohort to move to</option>
              {((classOptions ?? []) as any[]).map((g) => <option key={g.id} value={g.id}>{campusName.get(g.campus_id) ?? ''}: {g.name}{g.arm ? ` ${g.arm}` : ''}</option>)}
            </select>
            <input name="reason" placeholder="Reason (optional)" className="input input-sm sm:col-span-2" />
            <div className="sm:col-span-2"><button type="submit" className="btn-primary btn-sm btn">Transfer student</button></div>
          </form>
          {((transfers ?? []) as any[]).length > 0 && (
            <ul className="text-xs text-ink-muted flex flex-col gap-1 border-t border-surface-100 pt-2">
              {((transfers ?? []) as any[]).map((t) => {
                const l = Array.isArray(t.learner) ? t.learner[0] : t.learner
                return <li key={t.id}>{new Date(t.transferred_at).toLocaleDateString('en-NG', { dateStyle: 'medium' })}: {l ? `${l.first_name} ${l.last_name} (${l.admission_number ?? 'no number'})` : 'Student'} from {campusName.get(t.from_campus) ?? 'none'} to {campusName.get(t.to_campus) ?? 'none'}{t.reason ? ` - ${t.reason}` : ''}</li>
              })}
            </ul>
          )}
        </div>
      )}

      <div className="card p-5 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">Add a campus</h2>
        <form action={saveCampusAction} className="flex flex-col gap-2">
          <Fields />
          <div><button type="submit" className="btn-primary btn-sm btn">Add campus</button></div>
        </form>
      </div>
    </div>
  )
}
