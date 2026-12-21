import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { QUALIFICATIONS, PROGRAMME_TYPES, STUDY_MODES, STATUS_LABELS, ROLE_LABELS, statusTone, fmtDate, fmtDateTime } from '@/lib/personal/research'
import { saveProgrammeAction } from '../research-actions'

export const dynamic = 'force-dynamic'

function ProgrammeForm({ p }: { p?: any }) {
  return (
    <form action={saveProgrammeAction} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="back" value="/my-academics/research" />
      <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Qualification</label>
        <select name="qualification" required defaultValue={p?.qualification ?? ''} className="input input-sm"><option value="">Choose</option>{QUALIFICATIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Study mode</label>
        <select name="study_mode" defaultValue={p?.study_mode ?? ''} className="input input-sm"><option value="">Not stated</option>{STUDY_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div className="md:col-span-2 flex flex-col gap-2">
        <p className="text-xs text-ink-faint">What does your programme involve?</p>
        {PROGRAMME_TYPES.map(t => (
          <label key={t.value} className="flex items-start gap-2 text-sm"><input type="radio" name="programme_type" value={t.value} required defaultChecked={p?.programme_type === t.value} className="mt-1" /><span><strong>{t.title}.</strong> <span className="text-ink-muted">{t.text}</span></span></label>
        ))}
      </div>
      <input name="programme_name" defaultValue={p?.programme_name ?? ''} placeholder="Programme name, e.g. MSc Education" className="input input-sm" />
      <input name="research_area" defaultValue={p?.research_area ?? ''} placeholder="Research area" className="input input-sm" />
      <input name="research_title" defaultValue={p?.research_title ?? ''} placeholder="Research title (working title is fine)" className="input input-sm md:col-span-2" />
      <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Start date</label><input name="start" type="date" defaultValue={p?.start_date ?? ''} className="input input-sm" /></div>
      <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Expected completion</label><input name="expected" type="date" defaultValue={p?.expected_completion ?? ''} className="input input-sm" /></div>
      <div className="md:col-span-2"><button type="submit" className="btn-primary btn-sm btn">Save programme</button></div>
    </form>
  )
}

export default async function ResearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.rpc('personal_pg_dashboard')
  const d = (data ?? {}) as Record<string, any>
  const p = d.profile
  const done = Number(d.completed ?? 0)
  const total = Number(d.total ?? 0)
  const pct = total > 0 ? Math.round((100 * done) / total) : 0
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">My research journey</h1><p className="page-subtitle">For postgraduate students: track your programme, milestones, supervisors and meetings. This is a progress-management tool. It cannot approve proposals, ethical clearance, defences or awards.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      {!d.has_profile ? (
        <Section title="Set up your postgraduate programme" hint="Tell us what you are studying. A research-only programme gets no GPA; a coursework programme keeps its GPA and CGPA.">
          <ProgrammeForm />
        </Section>
      ) : (
        <>
          {(d.alerts as string[]).length > 0 && (
            <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><ul className="list-disc list-inside">{(d.alerts as string[]).map(a => <li key={a}>{a}</li>)}</ul></div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="card p-4"><p className="text-xs text-ink-faint">Qualification</p><p className="text-sm font-semibold text-ink">{QUALIFICATIONS.find(q => q[0] === p.qualification)?.[1] ?? p.qualification}</p></div>
            <div className="card p-4"><p className="text-xs text-ink-faint">Programme type</p><p className="text-sm font-semibold text-ink">{PROGRAMME_TYPES.find(t => t.value === p.programme_type)?.title}</p></div>
            <div className="card p-4"><p className="text-xs text-ink-faint">Milestones done</p><p className="text-2xl font-semibold text-ink">{done} / {total}</p></div>
            <div className="card p-4"><p className="text-xs text-ink-faint">Days to expected completion</p><p className="text-2xl font-semibold text-ink">{d.days_to_completion ?? '-'}</p></div>
          </div>
          <Section title={p.research_title ?? 'Research title not set'} hint={[p.programme_name, p.research_area].filter(Boolean).join(' \u00b7 ') || undefined}>
            <div className="h-2 bg-surface-100 rounded"><div className="h-2 bg-brand-500 rounded" style={{ width: `${pct}%` }} /></div>
            <p className="text-sm text-ink"><strong>Next action:</strong> {d.next_action}</p>
            {d.current && <p className="text-xs text-ink-muted">Current stage: {d.current.title} <Pill tone={statusTone(d.current.status)}>{STATUS_LABELS[d.current.status]}</Pill></p>}
            {d.next_meeting && <p className="text-xs text-ink-muted">Next supervisor meeting: {fmtDateTime(d.next_meeting.meeting_at)}{d.next_meeting.location ? `, ${d.next_meeting.location}` : ''}</p>}
            {d.latest_feedback && <p className="text-xs text-ink-muted">Latest feedback ({d.latest_feedback.milestone}): {d.latest_feedback.feedback}</p>}
            <div className="flex gap-3 text-sm"><Link href="/my-academics/research/milestones" className="text-brand-600 hover:underline">Milestones</Link><Link href="/my-academics/research/people" className="text-brand-600 hover:underline">Supervisors and meetings</Link></div>
          </Section>
          {(d.key_deadlines as any[]).length > 0 && (
            <Section title="Key deadlines">
              <ul className="text-sm flex flex-col gap-1">{(d.key_deadlines as any[]).map(k => (
                <li key={k.title}>{k.title}: {fmtDate(k.target_date)} <span className={`text-xs ${k.days_remaining < 0 ? 'text-red-600' : 'text-ink-faint'}`}>({k.days_remaining < 0 ? `${-k.days_remaining} day(s) overdue` : `${k.days_remaining} day(s) left`})</span></li>
              ))}</ul>
            </Section>
          )}
          {(d.supervisors as any[]).length > 0 && (
            <Section title="Supervisors" hint="Details you entered. They are labelled student-provided because they have not been verified.">
              <ul className="text-sm flex flex-col gap-1">{(d.supervisors as any[]).map(s => <li key={s.id}>{ROLE_LABELS[s.role]}: {s.name} <Pill tone={s.verified ? 'green' : 'gray'}>{s.label}</Pill></li>)}</ul>
            </Section>
          )}
          {!d.gpa_applicable && <p className="text-xs text-ink-faint">Your programme is research-only, so no GPA or CGPA is calculated. Your progress is shown by milestones instead.</p>}
          <details className="card p-5"><summary className="cursor-pointer text-sm font-semibold text-ink">Edit programme details</summary><div className="mt-3"><ProgrammeForm p={p} /></div></details>
        </>
      )}
    </div>
  )
}