import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import ClassPaymentPanel from './ClassPaymentPanel'
import AutoRefresh from './AutoRefresh'
import { hasActiveResultAccess } from '@/lib/billing/engine'

export const dynamic = 'force-dynamic'

const ALLOWED = ['admin', 'school_admin', 'principal', 'proprietor']
const fmt = (n: unknown) => Number(n ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default async function ResultRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const t = await getTranslations('reportsRequests')
  const sp = await searchParams
  const invoice = typeof sp.invoice === 'string' ? sp.invoice : null

  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: me } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!me?.organization_id || !ALLOWED.includes(String(me.role))) redirect('/dashboard')
  const orgId: string = me.organization_id

  const { data: rows } = await supabase
    .from('result_generation_requests')
    .select('id, group_id, term_id, submitted_by, active_student_count, status, submitted_at')
    .eq('organization_id', orgId)
    .order('submitted_at', { ascending: false })
  const list = (rows ?? []) as any[]

  const { data: ents } = await supabase
    .from('class_result_entitlements')
    .select('group_id, term_id, status')
    .eq('organization_id', orgId)
  const entMap = new Map<string, string>((ents ?? []).map((e: any) => [`${e.group_id}|${e.term_id}`, e.status]))
  let schoolPaid = false
  try { schoolPaid = await hasActiveResultAccess(orgId) } catch {}
  const statusOf = (r: any) => {
    const ent = entMap.get(`${r.group_id}|${r.term_id}`)
    if (ent) return ent
    if (schoolPaid && r.term_id === list[0]?.term_id && ['submitted', 'awaiting_payment'].includes(r.status)) return 'covered'
    return r.status
  }

  const { data: ledger } = await supabase
    .from('result_billing_ledger')
    .select('term_id, entry_type, amount_usd, amount_local, currency, gateway_reference, note, created_at')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(50)
  const history = (ledger ?? []) as any[]

  const groupIds = Array.from(new Set(list.map((r) => r.group_id)))
  const userIds = Array.from(new Set(list.map((r) => r.submitted_by).filter(Boolean)))
  const termIds = Array.from(new Set(list.map((r) => r.term_id).filter(Boolean)))
  const [{ data: groups }, { data: users }, { data: terms }] = await Promise.all([
    groupIds.length ? supabase.from('groups').select('id, name').in('id', groupIds) : Promise.resolve({ data: [] }),
    userIds.length ? supabase.from('users').select('id, name').in('id', userIds) : Promise.resolve({ data: [] }),
    termIds.length ? supabase.from('terms').select('id, name').in('id', termIds) : Promise.resolve({ data: [] }),
  ])
  const gName = new Map<string, string>((groups ?? []).map((g: any) => [g.id, g.name]))
  const uName = new Map<string, string>((users ?? []).map((u: any) => [u.id, u.name]))
  const tName = new Map<string, string>((terms ?? []).map((tm: any) => [tm.id, tm.name]))

  const LABEL: Record<string, string> = {
    submitted: t('statusSubmitted'),
    awaiting_payment: t('statusAwaitingPayment'),
    covered: t('statusCovered'),
    generated: t('statusGenerated'),
    published: t('statusPublished'),
    returned: t('statusReturned'),
    paid: t('statusPaid'),
    cancelled: t('statusCancelled'),
  }
  const ENTRY: Record<string, string> = {
    invoice: t('entryInvoice'),
    payment: t('entryPayment'),
    credit_allocation: t('entryCredit'),
    refund: t('entryRefund'),
    adjustment: t('entryAdjustment'),
  }

  const currentTerm = list[0]?.term_id
  const payable = list
    .filter((r) => r.term_id === currentTerm && ['submitted', 'awaiting_payment'].includes(statusOf(r)))
    .map((r) => ({ group_id: r.group_id as string, name: gName.get(r.group_id) ?? t('classFallback'), students: Number(r.active_student_count ?? 0), status: statusOf(r) }))

  const waitingStudents = payable.reduce((n, c) => n + c.students, 0)
  const unlocked = list.filter((r) => ['covered', 'paid', 'generated', 'published'].includes(statusOf(r))).length
  const paidUsd = history
    .filter((h) => h.term_id === currentTerm)
    .reduce((n, h) => n + (h.entry_type === 'payment' || h.entry_type === 'adjustment' ? Number(h.amount_usd) : h.entry_type === 'refund' ? -Number(h.amount_usd) : 0), 0)

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-5">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>

      {invoice && (
        <div className="card p-3 text-sm">
          {t('paymentSubmitted')} {invoice}{t('paymentSubmittedSuffix')}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card"><div className="stat-value">{list.length}</div><div className="stat-label">{t('statClassesSubmitted')}</div></div>
        <div className="stat-card"><div className="stat-value">{payable.length}</div><div className="stat-label">{t('statAwaiting')}</div></div>
        <div className="stat-card"><div className="stat-value">{waitingStudents}</div><div className="stat-label">{t('statWaitingStudents')}</div></div>
        <div className="stat-card border-green-200"><div className="stat-value text-green-600">{unlocked}</div><div className="stat-label">{t('statUnlocked')}</div></div>
      </div>

      <ClassPaymentPanel classes={payable} />
      <AutoRefresh active={payable.length > 0} />

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-muted border-b border-surface-200">
              <th className="p-3">{t('thClass')}</th><th className="p-3">{t('thClassTeacher')}</th><th className="p-3">{t('thTerm')}</th>
              <th className="p-3">{t('thActiveStudents')}</th><th className="p-3">{t('thSubmitted')}</th><th className="p-3">{t('thStatus')}</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-ink-faint">{t('noClassSubmitted')}</td></tr>}
            {list.map((r) => (
              <tr key={r.id} className="border-b border-surface-100">
                <td className="p-3 font-medium">{gName.get(r.group_id) ?? t('classFallback')}</td>
                <td className="p-3">{uName.get(r.submitted_by) ?? ''}</td>
                <td className="p-3">{tName.get(r.term_id) ?? ''}</td>
                <td className="p-3">{r.active_student_count}</td>
                <td className="p-3 whitespace-nowrap text-xs">{new Date(r.submitted_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td className="p-3">{LABEL[statusOf(r)] ?? statusOf(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card overflow-x-auto">
        <div className="p-3 border-b border-surface-200">
          <h2 className="font-semibold text-sm">{t('billingHistory')}</h2>
          <p className="text-xs text-ink-muted">{t('confirmedPayments')}{fmt(paidUsd)}{t('confirmedPaymentsSuffix')}</p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-muted border-b border-surface-200">
              <th className="p-3">{t('thDate')}</th><th className="p-3">{t('thEvent')}</th><th className="p-3">{t('thUsd')}</th>
              <th className="p-3">{t('thLocalAmount')}</th><th className="p-3">{t('thReference')}</th><th className="p-3">{t('thNote')}</th>
            </tr>
          </thead>
          <tbody>
            {history.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-ink-faint">{t('noBillingActivity')}</td></tr>}
            {history.map((h, i) => (
              <tr key={i} className="border-b border-surface-100">
                <td className="p-3 whitespace-nowrap text-xs">{new Date(h.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td className="p-3">{ENTRY[h.entry_type] ?? h.entry_type}</td>
                <td className="p-3">{fmt(h.amount_usd)}</td>
                <td className="p-3">{h.amount_local != null ? `${h.currency ?? ''} ${fmt(h.amount_local)}` : ''}</td>
                <td className="p-3 text-xs">{h.gateway_reference ?? ''}</td>
                <td className="p-3 text-xs">{h.note ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}