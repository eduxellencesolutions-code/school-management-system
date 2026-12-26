import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill, fmtNum } from '@/components/personal/ui'
import { createInviteAction, revokeInviteAction, decideJoinAction, releaseResultsAction, replyQueryAction } from '../../../connect-actions'

export const dynamic = 'force-dynamic'

export default async function ConnectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data: gb, error: gbErr } = await c.rpc('personal_course_gradebook', { p_course_id: id })
  if (gbErr || !gb) notFound()
  const course = (gb as any).course
  const { data, error } = await c.rpc('personal_course_connections', { p_course_id: id })
  if (error || !data) notFound()
  const d = data as Record<string, any>
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? ''
  const proto = h.get('x-forwarded-proto') ?? 'https'
  const origin = host ? `${proto}://${host}` : ''
  const B = `/solo-lecturer/courses/${id}/connect`
  const finalised = course.status === 'finalised'
  const students = (d.students ?? []) as any[]
  const linked = students.filter(x => x.linked).length
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <Link href={`/solo-lecturer/courses/${id}`} className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {course.code}</Link>
      <div><h1 className="page-title">Class connection: {course.code}</h1><p className="page-subtitle">Invite students to join, approve who is who, and release finalised results to their own accounts. Released results are labelled lecturer-released, not official institutional results.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      <Section title="Invitations" hint="Students open the link (or enter the code), sign in or register as a Student, and give their matric number. Students whose verified account email matches the email on your class list join straight away. Everyone else waits for your approval.">
        <form action={createInviteAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} />
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Maximum uses (optional)</label><input name="max_uses" type="number" min={1} className="input input-sm w-32" /></div>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Valid for days (optional)</label><input name="days" type="number" min={1} className="input input-sm w-32" /></div>
          <button type="submit" className="btn-primary btn-sm btn">Create invitation</button>
        </form>
        <ul className="flex flex-col gap-2 border-t border-surface-100 pt-3">
          {(d.invites as any[]).map(i => {
            const link = `${origin}/join/${i.code}`
            const text = `Join my ${course.code} class on Eduxellence Results: ${link} (code ${i.code})`
            return (
              <li key={i.id} className="text-sm flex flex-wrap items-center gap-2">
                <code className="text-xs bg-surface-100 px-1.5 py-0.5 rounded">{i.code}</code>
                <Pill tone={i.usable ? 'green' : 'gray'}>{i.status === 'revoked' ? 'Closed' : i.usable ? 'Active' : 'Used up or expired'}</Pill>
                <span className="text-xs text-ink-faint">{i.uses}{i.max_uses ? ` / ${i.max_uses}` : ''} use(s){i.expires_at ? `, expires ${new Date(i.expires_at).toLocaleDateString('en-NG')}` : ''}</span>
                {i.usable && <>
                  <span className="text-xs text-ink-muted break-all">{link}</span>
                  <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="text-xs text-brand-600 hover:underline">Share on WhatsApp</a>
                  <form action={revokeInviteAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={i.id} /><button type="submit" className="text-xs text-red-600 hover:underline">Close</button></form>
                </>}
              </li>
            )
          })}
          {(d.invites as any[]).length === 0 && <li className="text-sm text-ink-faint">No invitations yet.</li>}
        </ul>
      </Section>

      <Section title={`Join requests (${(d.requests as any[]).length})`} hint="Check the name and matric number against your class list before approving. Approving links that student account to the roster entry.">
        {(d.requests as any[]).map(r => (
          <div key={r.id} className="border border-surface-200 rounded p-3 text-sm flex flex-col gap-2">
            <p><strong>{r.student_name}</strong> {r.student_email ? <span className="text-xs text-ink-faint">({r.student_email})</span> : null} claims matric <strong>{r.claimed_matric}</strong></p>
            <p className="text-xs text-ink-muted">{r.on_roster ? `Your class list has ${r.roster_name} with this number${r.enrolled ? '.' : ', but not on this course. Approving will add them.'}` : 'No student on your class list has this matric number. Add them to your students first.'}</p>
            <form action={decideJoinAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={r.id} />
              <input name="note" placeholder="Note to the student (optional)" className="input input-sm w-64" />
              <button type="submit" name="decision" value="approve" className="btn-primary btn-sm btn">Approve</button>
              <button type="submit" name="decision" value="reject" className="btn-secondary btn-sm btn">Decline</button>
            </form>
          </div>
        ))}
        {(d.requests as any[]).length === 0 && <p className="text-sm text-ink-faint">No requests waiting.</p>}
      </Section>

      <Section title="Release results" hint={finalised ? `${linked} of ${students.length} student(s) have joined. Only they receive results. Releasing again after a correction sends the corrected version and keeps the old one.` : 'Finalise the course first. Release is available once results are final.'}>
        <form action={releaseResultsAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} /><button type="submit" disabled={!finalised} className="btn-primary btn-sm btn">Release results to joined students</button></form>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="py-2 pr-3">Matric</th><th className="pr-3">Name</th><th className="pr-3">Joined</th><th className="pr-3">Released</th><th>Student response</th></tr></thead>
            <tbody>{students.map(x => (
              <tr key={x.student_id} className="border-b border-surface-50">
                <td className="py-1.5 pr-3">{x.matric_no}</td><td className="pr-3">{x.name}</td>
                <td className="pr-3">{x.linked ? <Pill tone="green">Joined</Pill> : <Pill tone="gray">Not joined</Pill>}</td>
                <td className="pr-3">{x.release_version ? `Version ${x.release_version}` : '-'}</td>
                <td>{x.release_status ? <span className="text-xs">{x.release_status === 'accepted' ? 'Accepted' : x.release_status === 'released' ? 'Not yet accepted' : x.release_status}{x.query_status === 'open' ? ', query open' : x.query_status === 'resolved' ? ', query closed' : ''}</span> : '-'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Section>

      <Section title={`Student queries (${(d.open_queries as any[]).length})`} hint="A student cannot change your grade. If a grade is wrong, reply, then reopen the course with a reason, correct the score, finalise and release again.">
        {(d.open_queries as any[]).map(q => (
          <div key={q.release_id} className="border border-surface-200 rounded p-3 text-sm flex flex-col gap-2">
            <p><strong>{q.student_name}</strong> ({q.matric_no}) &middot; released grade {q.grade ?? '-'}{q.total != null ? `, total ${fmtNum(q.total)}` : ''}</p>
            <ul className="text-xs text-ink-muted flex flex-col gap-1">{(q.events as any[]).map((ev, i) => <li key={i}><strong>{ev.actor === 'student' ? 'Student' : 'You'}:</strong> {ev.message}</li>)}</ul>
            <form action={replyQueryAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value={B} /><input type="hidden" name="release_id" value={q.release_id} />
              <textarea name="message" required rows={2} placeholder="Your reply" className="input" />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="resolve" /> Close this query after replying</label>
              <div><button type="submit" className="btn-secondary btn-sm btn">Send reply</button></div>
            </form>
          </div>
        ))}
        {(d.open_queries as any[]).length === 0 && <p className="text-sm text-ink-faint">No open queries.</p>}
      </Section>
    </div>
  )
}