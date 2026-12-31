import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill, fmtNum } from '@/components/personal/ui'
import { createInviteAction, revokeInviteAction, decideJoinAction, releaseResultsAction, replyQueryAction } from '../../../connect-actions'

export const dynamic = 'force-dynamic'

export default async function ConnectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getTranslations('connect')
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

  const releaseHint = finalised
    ? t('releaseHintReady', { linked, students: students.length })
    : t('releaseHintNotReady')

  const inviteStatus = (i: any): string => {
    if (i.status === 'revoked') return t('invitationClosed')
    return i.usable ? t('invitationActive') : t('invitationUsedExpired')
  }

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <Link href={`/solo-lecturer/courses/${id}`} className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {course.code}</Link>
      <div><h1 className="page-title">{t('title', { code: course.code })}</h1><p className="page-subtitle">{t('subtitle')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />

      <Section title={t('invitationsTitle')} hint={t('invitationsHint')}>
        <form action={createInviteAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} />
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('maxUsesOptional')}</label><input name="max_uses" type="number" min={1} className="input input-sm w-32" /></div>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{t('validForDaysOptional')}</label><input name="days" type="number" min={1} className="input input-sm w-32" /></div>
          <button type="submit" className="btn-primary btn-sm btn">{t('createInvitation')}</button>
        </form>
        <ul className="flex flex-col gap-2 border-t border-surface-100 pt-3">
          {(d.invites as any[]).map(i => {
            const link = `${origin}/join/${i.code}`
            const text = `Join my ${course.code} class on Eduxellence Results: ${link} (code ${i.code})`
            return (
              <li key={i.id} className="text-sm flex flex-wrap items-center gap-2">
                <code className="text-xs bg-surface-100 px-1.5 py-0.5 rounded">{i.code}</code>
                <Pill tone={i.usable ? 'green' : 'gray'}>{inviteStatus(i)}</Pill>
                <span className="text-xs text-ink-faint">{i.uses}{i.max_uses ? ` / ${i.max_uses}` : ''} {t('usesFragment')}{i.expires_at ? t('expires', { date: new Date(i.expires_at).toLocaleDateString('en-NG') }) : ''}</span>
                {i.usable && <>
                  <span className="text-xs text-ink-muted break-all">{link}</span>
                  <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="text-xs text-brand-600 hover:underline">{t('shareOnWhatsApp')}</a>
                  <form action={revokeInviteAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={i.id} /><button type="submit" className="text-xs text-red-600 hover:underline">{t('close')}</button></form>
                </>}
              </li>
            )
          })}
          {(d.invites as any[]).length === 0 && <li className="text-sm text-ink-faint">{t('noInvitations')}</li>}
        </ul>
      </Section>

      <Section title={t('joinRequestsTitle', { n: (d.requests as any[]).length })} hint={t('joinRequestsHint')}>
        {(d.requests as any[]).map(r => (
          <div key={r.id} className="border border-surface-200 rounded p-3 text-sm flex flex-col gap-2">
            <p><strong>{r.student_name}</strong> {r.student_email ? <span className="text-xs text-ink-faint">({r.student_email})</span> : null} {t('claimsMatric')} <strong>{r.claimed_matric}</strong></p>
            <p className="text-xs text-ink-muted">{r.on_roster ? t(r.enrolled ? 'onRosterEnrolled' : 'onRosterNotEnrolled', { name: r.roster_name }) : t('noStudentWithMatric')}</p>
            <form action={decideJoinAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={r.id} />
              <input name="note" placeholder={t('noteToStudentOptional')} className="input input-sm w-64" />
              <button type="submit" name="decision" value="approve" className="btn-primary btn-sm btn">{t('approve')}</button>
              <button type="submit" name="decision" value="reject" className="btn-secondary btn-sm btn">{t('decline')}</button>
            </form>
          </div>
        ))}
        {(d.requests as any[]).length === 0 && <p className="text-sm text-ink-faint">{t('noRequestsWaiting')}</p>}
      </Section>

      <Section title={t('releaseTitle')} hint={releaseHint}>
        <form action={releaseResultsAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="course_id" value={id} /><button type="submit" disabled={!finalised} className="btn-primary btn-sm btn">{t('releaseResultsBtn')}</button></form>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100"><th className="py-2 pr-3">{t('thMatric')}</th><th className="pr-3">{t('thName')}</th><th className="pr-3">{t('thJoined')}</th><th className="pr-3">{t('thReleased')}</th><th>{t('thStudentResponse')}</th></tr></thead>
            <tbody>{students.map(x => (
              <tr key={x.student_id} className="border-b border-surface-50">
                <td className="py-1.5 pr-3">{x.matric_no}</td><td className="pr-3">{x.name}</td>
                <td className="pr-3">{x.linked ? <Pill tone="green">{t('joined')}</Pill> : <Pill tone="gray">{t('notJoined')}</Pill>}</td>
                <td className="pr-3">{x.release_version ? t('version', { n: x.release_version }) : '-'}</td>
                <td>{x.release_status ? <span className="text-xs">{x.release_status === 'accepted' ? t('accepted') : x.release_status === 'released' ? t('releasedNotAccepted') : x.release_status}{x.query_status === 'open' ? t('queryOpen') : x.query_status === 'resolved' ? t('queryClosed') : ''}</span> : '-'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Section>

      <Section title={t('queriesTitle', { n: (d.open_queries as any[]).length })} hint={t('queriesHint')}>
        {(d.open_queries as any[]).map(q => (
          <div key={q.release_id} className="border border-surface-200 rounded p-3 text-sm flex flex-col gap-2">
            <p><strong>{q.student_name}</strong> ({q.matric_no}) {t('releasedGrade')} {q.grade ?? '-'}{q.total != null ? t('total') + ' ' + fmtNum(q.total) : ''}</p>
            <ul className="text-xs text-ink-muted flex flex-col gap-1">{(q.events as any[]).map((ev, i) => <li key={i}><strong>{ev.actor === 'student' ? t('studentRole') : t('youRole')}:</strong> {ev.message}</li>)}</ul>
            <form action={replyQueryAction} className="flex flex-col gap-2">
              <input type="hidden" name="back" value={B} /><input type="hidden" name="release_id" value={q.release_id} />
              <textarea name="message" required rows={2} placeholder={t('yourReply')} className="input" />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="resolve" /> {t('closeAfterReplying')}</label>
              <div><button type="submit" className="btn-secondary btn-sm btn">{t('sendReply')}</button></div>
            </form>
          </div>
        ))}
        {(d.open_queries as any[]).length === 0 && <p className="text-sm text-ink-faint">{t('noOpenQueries')}</p>}
      </Section>
    </div>
  )
}
