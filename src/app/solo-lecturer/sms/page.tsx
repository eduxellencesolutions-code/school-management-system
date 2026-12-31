import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'
import { nigeriaRouteReady } from '@/lib/messaging/dispatch'
import SmsComposer from '@/components/personal/SmsComposer'
import SmsTopUp from '@/components/personal/SmsTopUp'
import SmsPhones from '@/components/personal/SmsPhones'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

type Rpc = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

const naira = (n: unknown) => `NGN ${Number(n ?? 0).toLocaleString('en-NG')}`
const when = (v: unknown) => (v ? new Date(String(v)).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '')
const buildLABEL = (tx: (key: any) => string): Record<string, string> => ({ purchase: tx('topUp'), deduction: tx('textSent'), refund: tx('refundForAFailedText'), adjustment: tx('adjustment') })

export default async function SmsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.soloLecturerSmsPage')
  const LABEL = buildLABEL(tx)
  const t = await getTranslations('soloLecturerSms')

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
        <h1 className="page-title">{t('title')}</h1>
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
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>
      {pickParam(sp, 'topup') && <p className="rounded bg-blue-50 px-3 py-2 text-sm text-blue-800">{t('thankYouPending')}</p>}

      <section className="card p-4 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2"><h2 className="font-semibold text-ink">{t('walletTitle')}</h2><p className="text-2xl font-bold text-ink">{naira(wallet.balance)}</p></div>
        <SmsTopUp />
        {wallet.ledger.length > 0 && (
          <details><summary className="cursor-pointer text-sm text-ink-muted">{t('walletHistory')}</summary>
            <table className="mt-2 w-full text-sm"><tbody>{wallet.ledger.map((l, i) => (
              <tr key={i} className="border-b border-surface-100"><td className="py-1 text-xs">{when(l.at)}</td><td>{LABEL[String(l.type)] ?? String(l.type)}</td><td className="text-right">{naira(l.amount)}</td><td className="text-right text-ink-muted">{naira(l.balance_after)}</td></tr>
            ))}</tbody></table>
          </details>
        )}
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('sendText')}</h2>
        <SmsComposer courses={courseList} students={studentList} routeNote={routeNote} />
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('studentPhones')}</h2>
        <SmsPhones />
        <p className="text-xs text-ink-muted">{t('phonesNote')}</p>
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{t('deliveryReports')}</h2>
        {batches.length === 0 ? <p className="text-sm text-ink-muted">{t('noTextsSent')}</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-200"><th className="py-1">{t('sent')}</th><th>{t('message')}</th><th>{t('delivered')}</th><th>{t('pending')}</th><th>{t('failed')}</th><th className="text-right">{t('charged')}</th><th /></tr></thead>
            <tbody>{batches.map((b) => (
              <tr key={String(b.batch_id)} className="border-b border-surface-100">
                <td className="py-1 text-xs">{when(b.sent_at)}</td><td>{String(b.preview ?? '')}</td><td>{String(b.successful)}</td><td>{String(b.pending)}</td><td>{String(b.failed)}</td>
                <td className="text-right">{naira(b.charged_ngn)}</td><td className="text-right"><Link className="text-brand-600 hover:underline" href={`/solo-lecturer/sms?batch=${String(b.batch_id)}`}>{t('details')}</Link></td>
              </tr>
            ))}</tbody>
          </table>
        )}
        {rows.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="font-medium text-ink">{t('batchDetails')}</h3>
            <table className="w-full text-sm"><tbody>{rows.map((r, i) => (
              <tr key={i} className="border-b border-surface-100"><td className="py-1">{String(r.name)}</td><td>{String(r.phone)}</td><td>{String(r.status)}</td><td className="text-ink-muted">{r.reason ? String(r.reason) : ''}</td><td className="text-right text-xs">{when(r.delivered_at ?? r.at)}</td></tr>
            ))}</tbody></table>
            <p className="text-xs text-ink-muted">{t('failedRefunded')}</p>
          </div>
        )}
      </section>
    </div>
  )
}