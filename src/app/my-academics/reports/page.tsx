import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import PayForPeriodButton from '@/components/personal/PayForPeriodButton'
import { generateStudentReportAction } from '../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

const SYMBOL: Record<string, string> = { NGN: '\u20a6', USD: '$' }

export default async function StudentReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsReportsPage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data: sum } = await c.rpc('personal_student_summary')
  const sems = (((sum as any)?.semesters) ?? []) as any[]
  const { data: ents } = await c.from('personal_entitlements').select('period_key').eq('status', 'active')
  const { data: runs } = await c.from('personal_student_report_runs').select('id, term_id, version_no, generated_at').order('generated_at', { ascending: false })
  const { data: opts } = await c.rpc('get_personal_price_options')
  const o = (opts ?? {}) as Record<string, any>
  const paid = new Set(((ents ?? []) as any[]).map(e => e.period_key))
  const gateways: string[] = o?.billing?.gateways ?? []
  const gpaApplicable = (sum as any)?.gpa_applicable !== false
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('semesterReports')}</h1><p className="page-subtitle">{tx('enteringGradesAndSeeingYour')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {!gpaApplicable && <p className="rounded border border-surface-200 bg-surface-50 p-3 text-sm text-ink-muted">{tx('yourProgrammeIsResearchOnly')} <Link href="/my-academics/research" className="text-brand-600 hover:underline">{tx('research')}</Link>.</p>}
      {gpaApplicable && sems.length === 0 && <p className="text-sm text-ink-muted">{tx('addASemesterAndIts')} <Link href="/my-academics/setup" className="text-brand-600 hover:underline">{tx('openTheSetupGuide')}</Link>.</p>}
      {gpaApplicable && sems.map(s => {
        const entitled = paid.has(s.term.id)
        const termRuns = ((runs ?? []) as any[]).filter(r => r.term_id === s.term.id)
        return (
          <Section key={s.term.id} title={`${s.term.session} ${s.term.name}`} hint={`${(s.courses as any[]).length} course(s)`}>
            {entitled ? (
              <form action={generateStudentReportAction}><input type="hidden" name="term_id" value={s.term.id} /><button type="submit" disabled={(s.courses as any[]).length === 0} className="btn-primary btn-sm btn">{tx('generateSemesterReport')}</button></form>
            ) : o?.available && gateways.length > 0 ? (
              <div className="flex flex-col gap-2">
                <a href={`/api/my-academics/semesters/${s.term.id}/preview-pdf`} target="_blank" rel="noreferrer" className="btn-secondary btn-sm btn w-fit">{tx('previewReportFirstFewCourses')}</a>
                <p className="text-sm text-ink">{tx('unlockThisSemesterSReport')} <strong>{SYMBOL[o.currency] ?? ''}{Number(o.price.charge).toLocaleString()}</strong></p>
                <div className="flex flex-wrap gap-2">{gateways.map(g => <PayForPeriodButton key={g} periodKey={s.term.id} amount={Number(o.price.charge)} provider={g as 'paystack' | 'flutterwave'} label={`Pay with ${g === 'paystack' ? 'Paystack' : 'Flutterwave'}`} />)}</div>
              </div>
            ) : <p className="text-sm text-ink-muted">{o?.billing?.message ?? o?.message ?? tx('onlinePaymentIsNotAvailable')}</p>}
            {termRuns.length > 0 && (
              <ul className="text-sm flex flex-col gap-1 border-t border-surface-100 pt-3">
                {termRuns.map(r => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2"><Link href={`/my-academics/reports/${r.id}`} className="hover:underline">{tx('semesterReport')}</Link><Pill tone="blue">{tx('version')} {r.version_no}</Pill><span className="text-xs text-ink-faint">{new Date(r.generated_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</span></li>
                ))}
              </ul>
            )}
          </Section>
        )
      })}
    </div>
  )
}