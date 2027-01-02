import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import PayForPeriodButton from '@/components/personal/PayForPeriodButton'
import SoloSeatPanel from '@/components/billing/SoloSeatPanel'
import { generateReportAction } from '../report-actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

const SYMBOL: Record<string, string> = { NGN: '\u20a6', USD: '$' }

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.soloLecturerReportsPage')
  const sp = await searchParams
  const { c } = await requirePersonal('solo_lecturer')
  const { data: terms } = await c.from('personal_terms').select('id, name, session_id').order('created_at', { ascending: false })
  const { data: sessions } = await c.from('personal_sessions').select('id, name')
  const { data: courses } = await c.from('personal_courses').select('id, term_id, code, title, status').order('code')
  const { data: ents } = await c.from('personal_entitlements').select('period_key').eq('status', 'active')
  const { data: runs } = await c.from('personal_report_runs').select('id, kind, term_id, course_id, version_no, generated_at').order('generated_at', { ascending: false })
  const { data: opts } = await c.rpc('get_personal_price_options')
  const o = (opts ?? {}) as Record<string, any>
  const paid = new Set(((ents ?? []) as any[]).map(e => e.period_key))
  const sessionName = new Map(((sessions ?? []) as any[]).map(s => [s.id, s.name]))
  const courseCode = new Map(((courses ?? []) as any[]).map(x => [x.id, x.code]))
  const B = '/solo-lecturer/reports'
  const gateways: string[] = o?.billing?.gateways ?? []
  const statusList = await Promise.all(((terms ?? []) as any[]).map(async (t: any) => {
    const { data } = await c.rpc('solo_generation_status', { p_term: t.id })
    return [t.id, data] as const
  }))
  const statusByTerm = new Map<string, any>(statusList)

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('resultReports')}</h1><p className="page-subtitle">{tx('setupScoresAndPreviewsAre')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {((terms ?? []) as any[]).length === 0 && <p className="text-sm text-ink-muted">{tx('createATermAndFinalise')} <Link href="/solo-lecturer/setup" className="text-brand-600 hover:underline">{tx('openTheSetupGuide')}</Link>.</p>}
      {((terms ?? []) as any[]).map(t => {
        const entitled = paid.has(t.id)
        const st = statusByTerm.get(t.id)
        const canGenerate = st ? Boolean(st.allowed) : entitled
        const fin = ((courses ?? []) as any[]).filter(x => x.term_id === t.id && x.status === 'finalised')
        const termRuns = ((runs ?? []) as any[]).filter(r => r.term_id === t.id)
        return (
          <Section key={t.id} title={`${sessionName.get(t.session_id) ?? ''}: ${t.name}`} hint={`${fin.length} finalised course(s)`}>
            {entitled ? (
              <>
              <p className="text-xs text-green-700">{tx('reportsForThisTermAre')}</p>
              {st && Number(st.seats_needed) > 0 && <SoloSeatPanel periodKey={t.id} />}
            </>
            ) : (
              <div className="flex flex-col gap-2">
                {st?.reason === 'free' ? (
                  <p className="text-xs text-green-700">{tx('freeForUpTo')} {st.free_limit} {tx('activeStudentsYouHave')} {st.active}.</p>
                ) : o?.available && gateways.length > 0 ? (
                  <>
                    <p className="text-sm text-ink">{tx('unlockResultReportsForThis')} <strong>{SYMBOL[o.currency] ?? ''}{Number(o.price.charge).toLocaleString()}</strong></p>
                    <div className="flex flex-wrap gap-2">
                      {gateways.map(g => <PayForPeriodButton key={g} periodKey={t.id} amount={Number(o.price.charge)} provider={g as 'paystack' | 'flutterwave'} label={`Pay with ${g === 'paystack' ? 'Paystack' : 'Flutterwave'}`} />)}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-ink-muted">{o?.billing?.message ?? o?.message ?? tx('onlinePaymentIsNotAvailable')}</p>
                )}
              </div>
            )}
            {canGenerate && fin.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {fin.map(x => (
                  <form key={x.id} action={generateReportAction}>
                    <input type="hidden" name="kind" value="course_sheet" /><input type="hidden" name="term_id" value={t.id} /><input type="hidden" name="course_id" value={x.id} />
                    <button type="submit" className="btn-primary btn-sm btn">{tx('resultSheet')} {x.code}</button>
                  </form>
                ))}
                <form action={generateReportAction}><input type="hidden" name="kind" value="term_summary" /><input type="hidden" name="term_id" value={t.id} /><button type="submit" className="btn-secondary btn-sm btn">{tx('termSummary')}</button></form>
              </div>
            )}
            {!canGenerate && fin.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {fin.map(x => (
                  <form key={x.id} action={generateReportAction}>
                    <input type="hidden" name="kind" value="course_sheet" /><input type="hidden" name="term_id" value={t.id} /><input type="hidden" name="course_id" value={x.id} />
                    <button type="submit" className="btn-secondary btn-sm btn">{tx('preview')} {x.code}</button>
                  </form>
                ))}
                <form action={generateReportAction}><input type="hidden" name="kind" value="term_summary" /><input type="hidden" name="term_id" value={t.id} /><button type="submit" className="btn-secondary btn-sm btn">{tx('previewTermSummary')}</button></form>
              </div>
            )}
            {canGenerate && fin.length === 0 && <p className="text-sm text-ink-muted">{tx('finaliseACourseInThis')}</p>}
            {termRuns.length > 0 && (
              <ul className="text-sm flex flex-col gap-1 border-t border-surface-100 pt-3">
                {termRuns.map(r => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2">
                    <Link href={`${B}/${r.id}`} className="hover:underline">{r.kind === 'term_summary' ? tx('termSummary') : `Result sheet ${courseCode.get(r.course_id) ?? ''}`}</Link>
                    <Pill tone="blue">{tx('version')} {r.version_no}</Pill>
                    <span className="text-xs text-ink-faint">{new Date(r.generated_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )
      })}
    </div>
  )
}
