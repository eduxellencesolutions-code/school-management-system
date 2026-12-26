import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'
import { nigeriaRouteReady } from '@/lib/messaging/dispatch'
import SmsComposer from '@/components/personal/SmsComposer'
import SmsTopUp from '@/components/personal/SmsTopUp'
import SmsPhones from '@/components/personal/SmsPhones'

export const dynamic = 'force-dynamic'

type Rpc = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

const naira = (n: unknown) => `NGN ${Number(n ?? 0).toLocaleString('en-NG')}`
const when = (v: unknown) => (v ? new Date(String(v)).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '')
const LABEL: Record<string, string> = { purchase: 'Top-up', deduction: 'Text sent', refund: 'Refund for a failed text', adjustment: 'Adjustment' }

export default async function SmsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c, user } = await requirePersonal('solo_lecturer')
  const db = hrServiceClient() as unknown as Rpc
  const batch = pickParam(sp, 'batch')
  const [w, rep, detail, courses, students] = await Promise.all([
    db.rpc('psms_wallet', { p_user: user.id }),
    db.rpc('psms_report', { p_user: user.id }),
    batch ? db.rpc('psms_report', { p_user: user.id, p_batch: batch }) : Promise.resolve({ data: null, error: null }),
    c.from('personal_courses').select('id, code, title').order('code'),
    c.from('personal_students').select('id, matric_no, full_name, phone').eq('status', 'active').order('full_name').limit(2000),
  ])

  if (w.error) {
    return (
      <div className="flex flex-col gap-3 max-w-3xl">
        <h1 className="page-title">Text messages</h1>
        <p className="text-sm text-ink-muted">{w.error.message}</p>
      </div>
    )
  }

  const wallet = (w.data ?? { balance: 0, ledger: [] }) as { balance: number; ledger: any[] }
  const batches = (rep.data ?? []) as any[]
  const rows = ((detail.data ?? []) as any[])
  const courseList = ((courses.data ?? []) as any[]).map((x) => ({ id: String(x.id), code: String(x.code), title: x.title ? String(x.title) : null }))
  const studentList = ((students.data ?? []) as any[]).map((s) => ({ id: String(s.id), label: `${String(s.full_name)} (${String(s.matric_no)})`, hasPhone: !!String(s.phone ?? '').trim() }))
  const routeNote = !twilioConfigured()
    ? 'Text messaging is not connected yet. You can prepare and review messages, but they cannot be sent until it is.'
    : !nigeriaRouteReady()
      ? 'Texting Nigerian numbers is not switched on yet. You can prepare and review messages, but they cannot be sent until it is.'
      : null

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div>
        <h1 className="page-title mb-1">Text messages</h1>
        <p className="page-subtitle">Send course notices to your students and yourself. You pay for the texts from your own prepaid wallet. Your subscription does not cover them, and students are never charged.</p>
      </div>
      {pickParam(sp, 'topup') && <p className="rounded bg-blue-50 px-3 py-2 text-sm text-blue-800">Thank you. We are confirming your payment. Your balance updates once it is confirmed, usually within a minute. Refresh to see it.</p>}

      <section className="card p-4 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2"><h2 className="font-semibold text-ink">Text wallet</h2><p className="text-2xl font-bold text-ink">{naira(wallet.balance)}</p></div>
        <SmsTopUp />
        {wallet.ledger.length > 0 && (
          <details><summary className="cursor-pointer text-sm text-ink-muted">Wallet history</summary>
            <table className="mt-2 w-full text-sm"><tbody>{wallet.ledger.map((l, i) => (
              <tr key={i} className="border-b border-surface-100"><td className="py-1 text-xs">{when(l.at)}</td><td>{LABEL[String(l.type)] ?? String(l.type)}</td><td className="text-right">{naira(l.amount)}</td><td className="text-right text-ink-muted">{naira(l.balance_after)}</td></tr>
            ))}</tbody></table>
          </details>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">Send a text</h2>
        <SmsComposer courses={courseList} students={studentList} routeNote={routeNote} />
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">Student phone numbers</h2>
        <SmsPhones />
        <p className="text-xs text-ink-muted">Your own number comes from your profile. Students who reply STOP or use the opt-out link are never texted again.</p>
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">Delivery reports</h2>
        {batches.length === 0 ? <p className="text-sm text-ink-muted">No texts sent yet.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-200"><th className="py-1">Sent</th><th>Message</th><th>Delivered</th><th>Pending</th><th>Failed</th><th className="text-right">Charged</th><th /></tr></thead>
            <tbody>{batches.map((b) => (
              <tr key={String(b.batch_id)} className="border-b border-surface-100">
                <td className="py-1 text-xs">{when(b.sent_at)}</td><td>{String(b.preview ?? '')}</td><td>{String(b.successful)}</td><td>{String(b.pending)}</td><td>{String(b.failed)}</td>
                <td className="text-right">{naira(b.charged_ngn)}</td><td className="text-right"><Link className="text-brand-600 hover:underline" href={`/solo-lecturer/sms?batch=${String(b.batch_id)}`}>Details</Link></td>
              </tr>
            ))}</tbody>
          </table>
        )}
        {rows.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="font-medium text-ink">Batch details</h3>
            <table className="w-full text-sm"><tbody>{rows.map((r, i) => (
              <tr key={i} className="border-b border-surface-100"><td className="py-1">{String(r.name)}</td><td>{String(r.phone)}</td><td>{String(r.status)}</td><td className="text-ink-muted">{r.reason ? String(r.reason) : ''}</td><td className="text-right text-xs">{when(r.delivered_at ?? r.at)}</td></tr>
            ))}</tbody></table>
            <p className="text-xs text-ink-muted">Failed texts are refunded to your wallet automatically.</p>
          </div>
        )}
      </section>
    </div>
  )
}