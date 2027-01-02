import { getTranslations } from 'next-intl/server'
import { requireOrgUser, pick, type SP } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'
import { Flash, Section, Pill, HrNav, label, fmt, statusTone } from '@/components/hr/ui'
import { submitRequestAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function MyCareerPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const t = await getTranslations('hr')
  const { supabase } = await requireOrgUser()
  const { data, error } = await archiveRpc(supabase, 'staff_my_profile')
  const cur = data?.current ?? {}
  const history: any[] = data?.history ?? []
  const appts: any[] = data?.appointments ?? []
  const cases: any[] = data?.promotion_cases ?? []
  const reqs: any[] = data?.correction_requests ?? []
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">{t('myCareer.title')}</h1>
        <p className="page-subtitle">{t('myCareer.subtitle')}</p>
      </div>
      <HrNav current="career" />
      <Flash ok={pick(sp, 'ok')} err={pick(sp, 'err') || error?.message} />
      <Section title={t('myCareer.currentAppointment')}>
        <dl className="grid grid-cols-2 md:grid-cols-3 gap-y-2 text-sm">
          <div><dt className="text-xs text-ink-faint">{t('myCareer.designation')}</dt><dd>{cur.designation ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('myCareer.department')}</dt><dd>{cur.department ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('myCareer.unit')}</dt><dd>{cur.unit ?? '-'}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('myCareer.status')}</dt><dd>{label(cur.status)}</dd></div>
          <div><dt className="text-xs text-ink-faint">{t('myCareer.since')}</dt><dd>{fmt(cur.since)}</dd></div>
        </dl>
      </Section>
      <Section title={t('myCareer.progression')}>
        <ul className="flex flex-col gap-1 text-sm">
          {history.filter((h: any) => !h.superseded).map((h: any) => (
            <li key={h.id}>
              {fmt(h.effective_date)}: {label(h.type)}
              {h.grade ? `, ${h.grade}` : ''}
              {h.designation ? `, ${h.designation}` : ''}
              {h.is_future ? t('myCareer.upcomingSuffix') : ''}
            </li>
          ))}
          {history.length === 0 && <li className="text-ink-faint">{t('myCareer.noCareerRecords')}</li>}
        </ul>
      </Section>
      <Section title={t('myCareer.appointmentsTitle')}>
        <ul className="flex flex-col gap-1 text-sm">
          {appts.map((a: any) => (
            <li key={a.id}>
              {a.nature === 'acting' ? `${t('myCareer.acting')} ` : ''}{a.type}{' '}
              <span className="text-xs text-ink-faint">
                {fmt(a.start_date)} {t('myCareer.to')} {a.end_date ? fmt(a.end_date) : t('myCareer.open')}
              </span>{' '}
              <Pill tone={statusTone(a.state)}>{label(a.state)}</Pill>
            </li>
          ))}
          {cases.map((k: any) => (
            <li key={k.id}>{t('myCareer.promotionTo', { grade: k.to_grade })} <Pill tone={statusTone(k.status)}>{label(k.status)}</Pill></li>
          ))}
          {appts.length + cases.length === 0 && <li className="text-ink-faint">{t('myCareer.nothingToShow')}</li>}
        </ul>
      </Section>
      <Section title={t('myCareer.correctionTitle')}>
        <form action={submitRequestAction} className="flex flex-col gap-2">
          <input type="hidden" name="back" value="/hr/my-career" />
          <input name="subject" required placeholder={t('myCareer.correctionSubject')} className="input input-sm" />
          <textarea name="details" rows={3} placeholder={t('myCareer.correctionDetails')} className="input" />
          <div><button type="submit" className="btn-primary btn-sm btn">{t('myCareer.sendRequest')}</button></div>
        </form>
        <ul className="text-xs text-ink-muted">
          {reqs.map((r: any) => (
            <li key={r.id}>
              {fmt(r.created_at)}: {r.subject} ({label(r.status)})
              {r.resolution_notes ? ` - ${r.resolution_notes}` : ''}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}