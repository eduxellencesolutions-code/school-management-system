import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { joinCourseAction } from '@/app/join/actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function LecturerCoursesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsCoursesPage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.rpc('personal_my_course_links')
  const links = (data ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('lecturerCourses')}</h1><p className="page-subtitle">{tx('joinAClassWithThe')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      <Section title={tx('joinWithACode')}>
        <form action={joinCourseAction} className="grid gap-2 md:grid-cols-3 items-end">
          <input type="hidden" name="from" value="courses" />
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('invitationCode')}</label><input name="code" required className="input input-sm" placeholder="e.g. 3F9A-12BC-77D0" /></div>
          <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('yourMatricOrRegistrationNumber')}</label><input name="matric" required className="input input-sm" /></div>
          <button type="submit" className="btn-primary btn-sm btn">{tx('join')}</button>
        </form>
      </Section>
      <Section title={tx('yourClasses')}>
        {links.length === 0 && <p className="text-sm text-ink-faint">{tx('youHaveNotJoinedAny')}</p>}
        <ul className="flex flex-col gap-2 text-sm">
          {links.map(l => (
            <li key={l.request_id} className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink">{l.course_code}: {l.course_title}</span>
              <span className="text-xs text-ink-faint">{l.lecturer} &middot; {l.session} {l.term}</span>
              <Pill tone={l.status === 'approved' ? 'green' : l.status === 'pending' ? 'amber' : 'gray'}>{l.status === 'approved' ? tx('joined') : l.status === 'pending' ? tx('waitingForApproval') : tx('declined')}</Pill>
              {l.note && <span className="text-xs text-ink-muted">{tx('note')} {l.note}</span>}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}