import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill, fmtNum } from '@/components/personal/ui'
import TrustBadge from '@/components/personal/TrustBadge'
import { fmtDateTime } from '@/lib/personal/research'
import { acceptReleaseAction, queryReleaseAction } from '../connect-actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

const buildEVENT_LABEL = (tx: (key: any) => string): Record<string, string> => ({
  released: tx('released'), accepted: tx('addedToYourRecord'), correction_accepted: tx('correctionAddedToYourRecord'), query: tx('youQueried'), reply: tx('lecturerReplied'),
  resolved: tx('queryClosed'), superseded: tx('replacedByACorrection'),
})

export default async function ReleasedResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsResultsPage')
  const EVENT_LABEL = buildEVENT_LABEL(tx)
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
      <div><h1 className="page-title">{tx('releasedResults')}</h1><p className="page-subtitle">{tx('resultsYourLecturersHaveSent')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {current.length === 0 && <p className="text-sm text-ink-muted">{tx('nothingHasBeenReleasedTo')} <Link href="/my-academics/courses" className="text-brand-600 hover:underline">{tx('lecturerCourses')}</Link>.</p>}
      {current.map(r => {
        const history = events.filter(e => all.filter(x => x.course_id === r.course_id && x.student_id === r.student_id).some(x => x.id === e.release_id))
        const accepted = r.status === 'accepted'
        const matching = termList.filter(t => t.scale && Number(t.scale.max_point) === Number(r.scale_max_point))
        return (
          <Section key={r.id} title={`${r.course_code}: ${r.course_title ?? ''}`} hint={`${r.session_name ?? ''} ${r.term_name ?? ''} \u00b7 Released by ${r.lecturer_name ?? 'your lecturer'}${r.institution ? `, ${r.institution}` : ''} \u00b7 Version ${r.version_no}`}>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>{tx('total')} <strong>{r.total != null ? fmtNum(r.total) : '-'}</strong></span>
              <span>{tx('grade')} <strong>{r.grade_letter ?? (r.outcome ?? '-')}</strong></span>
              <span>{tx('points')} <strong>{r.grade_points != null ? fmtNum(r.grade_points) : '-'}</strong></span>
              <span className="text-xs text-ink-faint">{tx('scale')} {r.scale_name ?? '-'}</span>
              <TrustBadge source="lecturer_released" />
              {accepted ? <Pill tone="green">{tx('inYourRecord')}</Pill> : <Pill tone="amber">{tx('notYetAdded')}</Pill>}
              {r.query_status === 'open' && <Pill tone="blue">{tx('queryOpen')}</Pill>}
              {r.query_status === 'resolved' && <Pill tone="gray">{tx('queryClosed')}</Pill>}
            </div>
            {r.version_no > 1 && <p className="text-xs text-amber-800">{tx('thisIsACorrectedVersion')} {accepted ? tx('yourRecordAlreadyUsesIt') : tx('addItToUpdateYour')}</p>}
            {!accepted && (
              <form action={acceptReleaseAction} className="flex flex-wrap items-end gap-2 border-t border-surface-100 pt-3">
                <input type="hidden" name="release_id" value={r.id} />
                <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('addToSemesterSameGrading')}{r.version_no > 1 ? '. Ignored if this updates a course already in your record.' : ''}</label>
                  <select name="term_id" className="input input-sm"><option value="">{tx('choose')}</option>{matching.map(t => <option key={t.id} value={t.id}>{t.session_name} {t.name} ({t.scale?.name})</option>)}</select></div>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="replace" /> {tx('replaceTheSameCourseIf')}</label>
                <button type="submit" className="btn-primary btn-sm btn">{tx('addToMyRecord')}</button>
                {matching.length === 0 && r.version_no === 1 && <p className="w-full text-xs text-amber-800">{tx('youHaveNoSemesterUsing')} {r.scale_max_point}{tx('pointScaleCreateOneUnder')}</p>}
              </form>
            )}
            <form action={queryReleaseAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="release_id" value={r.id} />
              <input name="message" required placeholder={tx('somethingLooksWrongTellYour')} className="input input-sm w-80" />
              <button type="submit" className="btn-secondary btn-sm btn">{tx('sendQuery')}</button>
            </form>
            <details className="text-xs text-ink-muted"><summary className="cursor-pointer">{tx('history')}</summary>
              <ul className="mt-2 flex flex-col gap-1">{history.map((e, i) => <li key={i}>{fmtDateTime(e.created_at)}: {EVENT_LABEL[e.event] ?? e.event}{e.message ? ` - ${e.message}` : ''}</li>)}</ul>
            </details>
          </Section>
        )
      })}
    </div>
  )
}