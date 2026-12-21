import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { ROLE_LABELS, fmtDateTime, toLocalInput } from '@/lib/personal/research'
import { saveSupervisorAction, deleteSupervisorAction, saveMeetingAction, deleteMeetingAction } from '../../research-actions'

export const dynamic = 'force-dynamic'

export default async function PeoplePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.rpc('personal_pg_dashboard')
  const d = (data ?? {}) as Record<string, any>
  const B = '/my-academics/research/people'
  if (!d.has_profile) return <div className="max-w-3xl flex flex-col gap-3"><h1 className="page-title">Supervisors and meetings</h1><p className="text-sm text-ink-muted">Set up your programme first on the <Link href="/my-academics/research" className="text-brand-600 hover:underline">research page</Link>.</p></div>
  const sups = (d.supervisors ?? []) as any[]
  const meetings = (d.meetings ?? []) as any[]
  const supForm = (s?: any) => (
    <form action={saveSupervisorAction} className="grid gap-2 md:grid-cols-4 items-end">
      <input type="hidden" name="back" value={B} />{s && <input type="hidden" name="id" value={s.id} />}
      <select name="role" defaultValue={s?.role ?? 'principal'} className="input input-sm">{Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <input name="name" required defaultValue={s?.name ?? ''} placeholder="Name" className="input input-sm md:col-span-2" />
      <input name="affiliation" defaultValue={s?.affiliation ?? ''} placeholder="Department or institution" className="input input-sm" />
      <input name="email" type="email" defaultValue={s?.email ?? ''} placeholder="Email" className="input input-sm md:col-span-2" />
      <input name="phone" defaultValue={s?.phone ?? ''} placeholder="Phone" className="input input-sm" />
      <button type="submit" className="btn-primary btn-sm btn">{s ? 'Save' : 'Add supervisor'}</button>
    </form>
  )
  const meetForm = (m?: any) => (
    <form action={saveMeetingAction} className="grid gap-2 md:grid-cols-4 items-end">
      <input type="hidden" name="back" value={B} />{m && <input type="hidden" name="id" value={m.id} />}
      <select name="supervisor_id" defaultValue={m?.supervisor_id ?? ''} className="input input-sm"><option value="">Supervisor</option>{sups.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <input name="meeting_at" type="datetime-local" required defaultValue={toLocalInput(m?.meeting_at)} className="input input-sm" />
      <input name="location" defaultValue={m?.location ?? ''} placeholder="Place or link" className="input input-sm" />
      <select name="status" defaultValue={m?.status ?? 'scheduled'} className="input input-sm"><option value="scheduled">Scheduled</option><option value="held">Held</option><option value="cancelled">Cancelled</option></select>
      <textarea name="notes" rows={2} defaultValue={m?.notes ?? ''} placeholder="Discussion notes" className="input md:col-span-2" />
      <textarea name="action_points" rows={2} defaultValue={m?.action_points ?? ''} placeholder="Agreed action points" className="input md:col-span-2" />
      <select name="feedback_status" defaultValue={m?.feedback_status ?? 'none'} className="input input-sm"><option value="none">No feedback expected</option><option value="awaiting">Awaiting feedback</option><option value="received">Feedback received</option></select>
      <input name="next_at" type="datetime-local" defaultValue={toLocalInput(m?.next_meeting_at)} className="input input-sm" title="Next meeting" />
      <button type="submit" className="btn-primary btn-sm btn">{m ? 'Save' : 'Add meeting'}</button>
    </form>
  )
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">Supervisors and meetings</h1><p className="page-subtitle">Details you enter are labelled student-provided. Times are shown exactly as you type them.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title="Supervisors">
        {sups.map(s => (
          <details key={s.id} className="border border-surface-200 rounded p-3">
            <summary className="cursor-pointer text-sm">{ROLE_LABELS[s.role]}: <strong>{s.name}</strong> <Pill tone={s.verified ? 'green' : 'gray'}>{s.label}</Pill></summary>
            <div className="mt-3 flex flex-col gap-2">{supForm(s)}<form action={deleteSupervisorAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={s.id} /><button type="submit" className="text-xs text-red-600 hover:underline">Remove</button></form></div>
          </details>
        ))}
        {sups.length === 0 && <p className="text-sm text-ink-faint">No supervisors recorded yet.</p>}
        <div className="border-t border-surface-100 pt-3">{supForm()}</div>
      </Section>
      <Section title="Meetings and feedback">
        {meetings.map(m => (
          <details key={m.id} className="border border-surface-200 rounded p-3">
            <summary className="cursor-pointer text-sm">{fmtDateTime(m.meeting_at)} {m.supervisor ? `with ${m.supervisor}` : ''} <Pill tone={m.status === 'held' ? 'green' : m.status === 'cancelled' ? 'gray' : 'blue'}>{m.status}</Pill>{m.feedback_status === 'awaiting' ? <Pill tone="amber">Awaiting feedback</Pill> : null}</summary>
            <div className="mt-3 flex flex-col gap-2">{meetForm(m)}<form action={deleteMeetingAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={m.id} /><button type="submit" className="text-xs text-red-600 hover:underline">Remove</button></form></div>
          </details>
        ))}
        {meetings.length === 0 && <p className="text-sm text-ink-faint">No meetings recorded yet.</p>}
        <div className="border-t border-surface-100 pt-3">{meetForm()}</div>
      </Section>
    </div>
  )
}