import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill, fmtNum } from '@/components/personal/ui'
import TrustBadge from '@/components/personal/TrustBadge'
import { fmtDateTime } from '@/lib/personal/research'
import { acceptReleaseAction, queryReleaseAction } from '../connect-actions'

export const dynamic = 'force-dynamic'

const EVENT_LABEL: Record<string, string> = {
  released: 'Released', accepted: 'Added to your record', correction_accepted: 'Correction added to your record', query: 'You queried', reply: 'Lecturer replied',
  resolved: 'Query closed', superseded: 'Replaced by a correction',
}

export default async function ReleasedResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data: rel } = await c.from('personal_result_releases').select('*').order('released_at', { ascending: false })
  const { data: ev } = await c.from('personal_release_events').select('release_id, actor_role, event, message, created_at').order('created_at')
  const { data: terms } = await c.from('personal_student_terms').select('id, session_name, name, scale_id').order('session_name')
  const { data: scales } = await c.from('personal_grading_scales').select('id, name, max_point')
  const scaleById = new Map(((scales ?? []) as any[]).map(x => [x.id, x]))
  const termList = ((terms ?? []) as any[]).map(t => ({ ...t, scale: scaleById.get(t.scale_id) }))
  const all = (rel ?? []) as any[]
  const current = all.filter(r => r.is_current)
  const events = (ev ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">Released results</h1><p className="page-subtitle">Results your lecturers have sent you. They are lecturer-released, not official institutional results. You cannot change a lecturer&apos;s grade, but you can add it to your record or query it.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {current.length === 0 && <p className="text-sm text-ink-muted">Nothing has been released to you yet. Join a class under <Link href="/my-academics/courses" className="text-brand-600 hover:underline">Lecturer courses</Link>.</p>}
      {current.map(r => {
        const history = events.filter(e => all.filter(x => x.course_id === r.course_id && x.student_id === r.student_id).some(x => x.id === e.release_id))
        const accepted = r.status === 'accepted'
        const matching = termList.filter(t => t.scale && Number(t.scale.max_point) === Number(r.scale_max_point))
        return (
          <Section key={r.id} title={`${r.course_code}: ${r.course_title ?? ''}`} hint={`${r.session_name ?? ''} ${r.term_name ?? ''} \u00b7 Released by ${r.lecturer_name ?? 'your lecturer'}${r.institution ? `, ${r.institution}` : ''} \u00b7 Version ${r.version_no}`}>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>Total <strong>{r.total != null ? fmtNum(r.total) : '-'}</strong></span>
              <span>Grade <strong>{r.grade_letter ?? (r.outcome ?? '-')}</strong></span>
              <span>Points <strong>{r.grade_points != null ? fmtNum(r.grade_points) : '-'}</strong></span>
              <span className="text-xs text-ink-faint">Scale: {r.scale_name ?? '-'}</span>
              <TrustBadge source="lecturer_released" />
              {accepted ? <Pill tone="green">In your record</Pill> : <Pill tone="amber">Not yet added</Pill>}
              {r.query_status === 'open' && <Pill tone="blue">Query open</Pill>}
              {r.query_status === 'resolved' && <Pill tone="gray">Query closed</Pill>}
            </div>
            {r.version_no > 1 && <p className="text-xs text-amber-800">This is a corrected version. {accepted ? 'Your record already uses it.' : 'Add it to update your record.'}</p>}
            {!accepted && (
              <form action={acceptReleaseAction} className="flex flex-wrap items-end gap-2 border-t border-surface-100 pt-3">
                <input type="hidden" name="release_id" value={r.id} />
                <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Add to semester (same grading scale){r.version_no > 1 ? '. Ignored if this updates a course already in your record.' : ''}</label>
                  <select name="term_id" className="input input-sm"><option value="">Choose</option>{matching.map(t => <option key={t.id} value={t.id}>{t.session_name} {t.name} ({t.scale?.name})</option>)}</select></div>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="replace" /> Replace the same course if I already entered it</label>
                <button type="submit" className="btn-primary btn-sm btn">Add to my record</button>
                {matching.length === 0 && r.version_no === 1 && <p className="w-full text-xs text-amber-800">You have no semester using a {r.scale_max_point}-point scale. Create one under Semesters first.</p>}
              </form>
            )}
            <form action={queryReleaseAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="release_id" value={r.id} />
              <input name="message" required placeholder="Something looks wrong? Tell your lecturer" className="input input-sm w-80" />
              <button type="submit" className="btn-secondary btn-sm btn">Send query</button>
            </form>
            <details className="text-xs text-ink-muted"><summary className="cursor-pointer">History</summary>
              <ul className="mt-2 flex flex-col gap-1">{history.map((e, i) => <li key={i}>{fmtDateTime(e.created_at)}: {EVENT_LABEL[e.event] ?? e.event}{e.message ? ` - ${e.message}` : ''}</li>)}</ul>
            </details>
          </Section>
        )
      })}
    </div>
  )
}