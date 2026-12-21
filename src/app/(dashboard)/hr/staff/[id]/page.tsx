import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { requireOrgUser, orgLists, pick, isDenied, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, NoAccess, Section, Pill, HrNav, label, fmt, statusTone } from '@/components/hr/ui'
import {
  saveProfileAction, recordEventAction, supersedeEventAction, openCaseAction, recordAppointmentAction, endAppointmentAction, cancelAppointmentAction,
} from '../../actions'

export const dynamic = 'force-dynamic'

const EVENT_TYPES = ['initial_appointment', 'promotion', 'grade_change', 'transfer', 'redesignation', 'confirmation', 'secondment', 'leave', 'resumption', 'reinstatement', 'exit']
const STATUSES = ['active', 'on_leave', 'seconded', 'suspended', 'retired', 'resigned', 'terminated', 'deceased']

export default async function StaffProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params
  const sp = await searchParams
  const { supabase } = await requireOrgUser()
  const { data: career, error } = await archiveRpc(supabase, 'staff_career_history', { p_user_id: id })
  if (isDenied(error) || !career) return <div className="flex flex-col gap-4 max-w-3xl"><Link href="/hr" className="text-sm text-ink-muted">Back to staff</Link><NoAccess message={error?.message} /></div>

  const cur = career.current ?? {}
  const history: any[] = career.history ?? []
  const { data: est } = await archiveRpc(supabase, 'staff_establishment')
  const { data: appts } = await archiveRpc(supabase, 'staff_appointments', { p_user_id: id })
  const { data: cases } = await archiveRpc(supabase, 'staff_promotion_cases', { p_status: null, p_user_id: id })
  const { faculties, departments } = await orgLists(supabase)
  const c = supabase as unknown as { from: (t: string) => any }
  const { data: aptypes } = await c.from('staff_appointment_types').select('id, name, level').eq('is_active', true).order('sort_order')

  const categories: any[] = est?.categories ?? []
  const grades: any[] = (est?.grades ?? []).filter((g: any) => g.is_active)
  const designations: any[] = (est?.designations ?? []).filter((d: any) => d.is_active)
  const units: any[] = (est?.units ?? []).filter((u: any) => u.is_active)
  const catName = new Map(categories.map((x: any) => [x.id, x.name]))
  const B = `/hr/staff/${id}`

  const checkGrade = pick(sp, 'check')
  const checkOn = pick(sp, 'on') || new Date().toISOString().slice(0, 10)
  const elig = checkGrade ? (await archiveRpc(supabase, 'staff_check_eligibility', { p_user_id: id, p_to_grade: checkGrade, p_effective: checkOn })) : null

  const gradeOptions = grades.map((g: any) => <option key={g.id} value={g.id}>{String(catName.get(g.category_id) ?? '')}: {g.name}</option>)
  const desOptions = designations.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)
  const depOptions = departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)
  const facOptions = faculties.map(f => <option key={f.id} value={f.id}>{f.name}</option>)
  const unitOptions = units.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <Link href="/hr" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Staff</Link>
      <div>
        <h1 className="page-title flex items-center gap-2">{cur.name} <Pill tone={statusTone(cur.status)}>{label(cur.status)}</Pill></h1>
        <p className="page-subtitle">{cur.email}{cur.staff_number ? ` \u00b7 Staff no. ${cur.staff_number}` : ''}</p>
      </div>
      <HrNav current="staff" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err')} />

      <Section title="Current appointment">
        <dl className="grid grid-cols-2 md:grid-cols-3 gap-y-2 text-sm">
          <div><dt className="text-xs text-ink-faint">Category</dt><dd>{cur.category ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">Rank or grade</dt><dd>{cur.grade ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">Designation</dt><dd>{cur.designation ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">Faculty</dt><dd>{cur.faculty ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">Department</dt><dd>{cur.department ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">Unit</dt><dd>{cur.unit ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">In this position since</dt><dd>{fmt(cur.since)}</dd></div>
          <div><dt className="text-xs text-ink-faint">Employed since</dt><dd>{fmt(cur.employment_date)}</dd></div>
          {cur.upcoming && <div><dt className="text-xs text-ink-faint">Upcoming</dt><dd className="text-blue-700">{cur.upcoming.grade ?? label(cur.upcoming.type)} from {fmt(cur.upcoming.effective_date)}</dd></div>}
        </dl>
        <form action={saveProfileAction} className="flex flex-wrap gap-2 items-end border-t border-surface-100 pt-3">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="user_id" value={id} />
          <input name="staff_number" defaultValue={cur.staff_number ?? ''} placeholder="Staff number" className="input input-sm" />
          <select name="category_id" defaultValue="" className="input input-sm"><option value="">Category (unchanged)</option>{categories.filter((x: any) => x.is_active).map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <input name="employment_date" type="date" defaultValue={cur.employment_date ?? ''} className="input input-sm" />
          <button type="submit" className="btn-secondary btn-sm btn">Save profile</button>
        </form>
      </Section>

      <Section title="Career history" hint="Nothing is ever overwritten. A correction adds a new record and keeps the original.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100">
              <th className="py-2 pr-3">Effective</th><th className="pr-3">Event</th><th className="pr-3">Rank or grade</th><th className="pr-3">Designation</th><th className="pr-3">Department or unit</th><th className="pr-3">Status</th><th>Approved by and notes</th>
            </tr></thead>
            <tbody>
              {history.map((h: any) => (
                <tr key={h.id} className={`border-b border-surface-50 align-top ${h.superseded ? 'opacity-50' : ''}`}>
                  <td className="py-2 pr-3 whitespace-nowrap">{fmt(h.effective_date)}{h.is_future ? <span className="block text-[10px] text-blue-700">Upcoming</span> : null}</td>
                  <td className="pr-3">{label(h.type)}{h.superseded ? <span className="block text-[10px] text-amber-700">Corrected</span> : null}</td>
                  <td className="pr-3">{h.previous_grade && h.previous_grade !== h.grade ? `${h.previous_grade} to ` : ''}{h.grade ?? '-'}</td>
                  <td className="pr-3">{h.designation ?? '-'}</td>
                  <td className="pr-3 text-xs">{[h.department, h.unit].filter(Boolean).join(' / ') || '-'}</td>
                  <td className="pr-3">{label(h.status)}</td>
                  <td className="text-xs text-ink-muted">{h.authority ?? ''}{h.reason ? ` \u00b7 ${h.reason}` : ''}{h.notes ? ` \u00b7 ${h.notes}` : ''}<span className="block text-ink-faint">Recorded by {h.recorded_by ?? '-'}</span></td>
                </tr>
              ))}
              {history.length === 0 && <tr><td colSpan={7} className="py-4 text-center text-ink-faint">No career records yet. Record the initial appointment below.</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Record a career event" hint="Use this for initial appointments, transfers, redesignations, leave, secondment, reinstatement and exits, and to enter past promotions. New promotions should go through the promotion workflow below.">
        <form action={recordEventAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="user_id" value={id} />
          <select name="type" required className="input input-sm">{EVENT_TYPES.map(t => <option key={t} value={t}>{label(t)}</option>)}</select>
          <input name="effective" type="date" required className="input input-sm" title="Effective date" />
          <select name="grade_id" className="input input-sm"><option value="">Rank or grade (unchanged)</option>{gradeOptions}</select>
          <select name="designation_id" className="input input-sm"><option value="">Designation (unchanged)</option>{desOptions}</select>
          <select name="faculty_id" className="input input-sm"><option value="">Faculty (unchanged)</option>{facOptions}</select>
          <select name="department_id" className="input input-sm"><option value="">Department (unchanged)</option>{depOptions}</select>
          <select name="unit_id" className="input input-sm"><option value="">Unit (unchanged)</option>{unitOptions}</select>
          <select name="status" className="input input-sm"><option value="">Status (automatic)</option>{STATUSES.map(t => <option key={t} value={t}>{label(t)}</option>)}</select>
          <input name="approval_date" type="date" className="input input-sm" title="Approval date" />
          <input name="authority" placeholder="Approving authority" className="input input-sm md:col-span-2" />
          <input name="reason" placeholder="Reason" className="input input-sm" />
          <input name="notes" placeholder="Notes" className="input input-sm md:col-span-3" />
          <button type="submit" className="btn-primary btn-sm btn">Add record</button>
        </form>
      </Section>

      <Section title="Correct a record" hint="Pick the record to replace and say why. The original stays visible in the history.">
        <form action={supersedeEventAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} />
          <select name="event_id" required className="input input-sm md:col-span-2"><option value="">Record to correct</option>
            {history.filter((h: any) => !h.superseded).map((h: any) => <option key={h.id} value={h.id}>{fmt(h.effective_date)}: {label(h.type)}{h.grade ? ` (${h.grade})` : ''}</option>)}</select>
          <input name="effective" type="date" className="input input-sm" title="New effective date (optional)" />
          <select name="grade_id" className="input input-sm"><option value="">Rank or grade (keep)</option>{gradeOptions}</select>
          <select name="designation_id" className="input input-sm"><option value="">Designation (keep)</option>{desOptions}</select>
          <select name="department_id" className="input input-sm"><option value="">Department (keep)</option>{depOptions}</select>
          <input name="reason" required placeholder="Why is this being corrected?" className="input input-sm md:col-span-2" />
          <button type="submit" className="btn-secondary btn-sm btn">Record correction</button>
        </form>
      </Section>

      <Section title="Promotion" hint="An eligibility check only assists HR. A promotion takes effect only after the approval steps.">
        <form method="get" className="flex flex-wrap gap-2 items-end">
          <select name="check" defaultValue={checkGrade} className="input input-sm"><option value="">Check eligibility for...</option>{gradeOptions}</select>
          <input name="on" type="date" defaultValue={checkOn} className="input input-sm" />
          <button type="submit" className="btn-secondary btn-sm btn">Check</button>
        </form>
        {elig && (elig.error ? <p className="text-sm text-red-600">{elig.error.message}</p> : (
          <div className="text-sm rounded border border-surface-200 p-3 flex flex-col gap-1">
            <p>{elig.data.from_grade} to {elig.data.to_grade}: {elig.data.eligible_for_consideration ? <Pill tone="green">Eligible for consideration</Pill> : <Pill tone="amber">Not yet eligible</Pill>}</p>
            <p className="text-xs text-ink-muted">Years in current grade: {elig.data.years_in_grade}{elig.data.rule_configured ? ` (minimum ${elig.data.min_years})` : ' (no rule configured for this step)'}</p>
            {(elig.data.required_documents ?? []).length > 0 && <p className="text-xs text-ink-muted">Documents needed: {(elig.data.required_documents ?? []).join(', ')}</p>}
            {(elig.data.requirements_to_confirm ?? []).length > 0 && <p className="text-xs text-ink-muted">To confirm: {(elig.data.requirements_to_confirm ?? []).join(', ')}</p>}
            {elig.data.reason && <p className="text-xs text-amber-700">{elig.data.reason}</p>}
          </div>
        ))}
        <form action={openCaseAction} className="flex flex-wrap gap-2 items-end">
          <input type="hidden" name="back" value="/hr/promotions" /><input type="hidden" name="user_id" value={id} />
          <select name="to_grade" required defaultValue={checkGrade} className="input input-sm"><option value="">Promote to...</option>{gradeOptions}</select>
          <input name="effective" type="date" required defaultValue={checkOn} className="input input-sm" title="Proposed effective date" />
          <input name="notes" placeholder="Notes" className="input input-sm" />
          <button type="submit" className="btn-primary btn-sm btn">Open promotion case</button>
        </form>
        <ul className="flex flex-col gap-1 text-sm">
          {((cases ?? []) as any[]).map(k => (
            <li key={k.id}>{k.from_grade} to {k.to_grade}, effective {fmt(k.effective_date)} <Pill tone={statusTone(k.status)}>{label(k.status)}</Pill></li>
          ))}
        </ul>
        <Link href="/hr/promotions" className="text-xs text-brand-600 hover:underline">Open the promotions board</Link>
      </Section>

      <Section title="Appointments and acting roles" hint="Leadership posts, acting roles, secondments and temporary duties. They never change the substantive rank.">
        <ul className="flex flex-col gap-2 text-sm">
          {((appts ?? []) as any[]).map(a => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{a.nature === 'acting' ? 'Acting ' : ''}{a.type}{[a.faculty, a.department, a.unit].filter(Boolean).length ? `, ${[a.department, a.faculty, a.unit].filter(Boolean)[0]}` : ''} <span className="text-xs text-ink-faint">{fmt(a.start_date)} to {a.end_date ? fmt(a.end_date) : 'open'}</span> <Pill tone={statusTone(a.state)}>{label(a.state)}</Pill></span>
              {(a.state === 'active' || a.state === 'scheduled') && (
                <span className="flex gap-2">
                  <form action={endAppointmentAction} className="flex gap-1"><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={a.id} /><input name="end" type="date" className="input input-sm" /><button className="btn-secondary btn-sm btn" type="submit">End</button></form>
                  <form action={cancelAppointmentAction} className="flex gap-1"><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={a.id} /><input name="reason" required placeholder="Reason" className="input input-sm" /><button className="btn-secondary btn-sm btn" type="submit">Cancel</button></form>
                </span>
              )}
            </li>
          ))}
          {((appts ?? []) as any[]).length === 0 && <li className="text-ink-faint">No appointments recorded.</li>}
        </ul>
        <form action={recordAppointmentAction} className="grid gap-2 md:grid-cols-4 items-end border-t border-surface-100 pt-3">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="user_id" value={id} />
          <select name="type_id" required className="input input-sm"><option value="">Post</option>{((aptypes ?? []) as any[]).map(t => <option key={t.id} value={t.id}>{t.name} ({label(t.level)})</option>)}</select>
          <select name="nature" className="input input-sm"><option value="substantive">Substantive</option><option value="acting">Acting</option><option value="temporary">Temporary</option><option value="contract">Contract</option></select>
          <input name="start" type="date" required className="input input-sm" title="Start date" />
          <input name="end" type="date" className="input input-sm" title="End date (optional)" />
          <select name="faculty_id" className="input input-sm"><option value="">Faculty</option>{facOptions}</select>
          <select name="department_id" className="input input-sm"><option value="">Department</option>{depOptions}</select>
          <select name="unit_id" className="input input-sm"><option value="">Unit</option>{unitOptions}</select>
          <input name="authority" placeholder="Appointing authority" className="input input-sm" />
          <input name="notes" placeholder="Notes" className="input input-sm md:col-span-3" />
          <button type="submit" className="btn-primary btn-sm btn">Record appointment</button>
        </form>
      </Section>
    </div>
  )
}