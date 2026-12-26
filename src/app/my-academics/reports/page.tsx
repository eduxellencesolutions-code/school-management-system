import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import PayForPeriodButton from '@/components/personal/PayForPeriodButton'
import { generateStudentReportAction } from '../actions'

export const dynamic = 'force-dynamic'

const SYMBOL: Record<string, string> = { NGN: '\u20a6', USD: '$' }

export default async function StudentReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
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
      <div><h1 className="page-title">Semester reports</h1><p className="page-subtitle">Entering grades and seeing your GPA is free. One payment unlocks the report for a semester, and it includes your CGPA to date. After that you can regenerate that semester&apos;s report whenever your records change, and every version is kept.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {!gpaApplicable && <p className="rounded border border-surface-200 bg-surface-50 p-3 text-sm text-ink-muted">Your programme is research-only, so there is no semester GPA report. Your research progress is under <Link href="/my-academics/research" className="text-brand-600 hover:underline">Research</Link>.</p>}
      {gpaApplicable && sems.length === 0 && <p className="text-sm text-ink-muted">Add a semester and its courses first. <Link href="/my-academics/setup" className="text-brand-600 hover:underline">Open the setup guide</Link>.</p>}
      {gpaApplicable && sems.map(s => {
        const entitled = paid.has(s.term.id)
        const termRuns = ((runs ?? []) as any[]).filter(r => r.term_id === s.term.id)
        return (
          <Section key={s.term.id} title={`${s.term.session} ${s.term.name}`} hint={`${(s.courses as any[]).length} course(s)`}>
            {entitled ? (
              <form action={generateStudentReportAction}><input type="hidden" name="term_id" value={s.term.id} /><button type="submit" disabled={(s.courses as any[]).length === 0} className="btn-primary btn-sm btn">Generate semester report</button></form>
            ) : o?.available && gateways.length > 0 ? (
              <div className="flex flex-col gap-2">
                <a href={`/api/my-academics/semesters/${s.term.id}/preview-pdf`} target="_blank" rel="noreferrer" className="btn-secondary btn-sm btn w-fit">Preview report (first few courses)</a>
                <p className="text-sm text-ink">Unlock this semester&apos;s report: <strong>{SYMBOL[o.currency] ?? ''}{Number(o.price.charge).toLocaleString()}</strong></p>
                <div className="flex flex-wrap gap-2">{gateways.map(g => <PayForPeriodButton key={g} periodKey={s.term.id} amount={Number(o.price.charge)} provider={g as 'paystack' | 'flutterwave'} label={`Pay with ${g === 'paystack' ? 'Paystack' : 'Flutterwave'}`} />)}</div>
              </div>
            ) : <p className="text-sm text-ink-muted">{o?.billing?.message ?? o?.message ?? 'Online payment is not available for your account yet.'}</p>}
            {termRuns.length > 0 && (
              <ul className="text-sm flex flex-col gap-1 border-t border-surface-100 pt-3">
                {termRuns.map(r => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2"><Link href={`/my-academics/reports/${r.id}`} className="hover:underline">Semester report</Link><Pill tone="blue">Version {r.version_no}</Pill><span className="text-xs text-ink-faint">{new Date(r.generated_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</span></li>
                ))}
              </ul>
            )}
          </Section>
        )
      })}
    </div>
  )
}