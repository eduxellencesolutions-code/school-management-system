import { requireMessagingAdmin } from '@/lib/messaging/access'
import { applyHistoryFilters, HISTORY_STATUSES, parseHistoryFilters } from '@/lib/messaging/history'
import { resendMessage } from './actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

type SearchParams = Promise<Record<string, string | undefined>>

const PAGE = 50
const buildLABEL = (tx: (key: any) => string): Record<string, string> => ({ queued: tx('waiting'), submitted: tx('sentToNetwork'), delivered: tx('delivered'), failed: tx('failed') })
const TONE: Record<string, string> = {
  queued: 'bg-gray-100 text-gray-700',
  submitted: 'bg-blue-50 text-blue-700',
  delivered: 'bg-green-50 text-green-700',
  failed: 'bg-red-50 text-red-700',
}
const naira = (n: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n)
const input = 'border border-surface-200 rounded px-2 py-1.5 text-sm bg-white'

export default async function HistoryPage({ searchParams }: { searchParams: SearchParams }) {
  const tx = await getTx('auto.dashboardMessagingHistoryPage')
  const LABEL = buildLABEL(tx)
  const sp = await searchParams
  const { supabase } = await requireMessagingAdmin()
  const f = parseHistoryFilters(sp)
  const page = Math.max(1, Math.min(1000, Number.parseInt(sp.page ?? '1', 10) || 1))

  let contactIds: string[] = []
  if (f.q) {
    const { data } = await supabase.from('contacts').select('id').ilike('display_name', `%${f.q}%`).limit(50)
    contactIds = (data ?? []).map((c: any) => c.id)
  }

  let query = (supabase as any)
    .from('messages')
    .select('id, contact_id, recipient_e164, status, purpose, segments, charge_amount, failed_reason, body, idempotency_key, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1)
  query = applyHistoryFilters(query, f, contactIds)
  const { data, count } = await query
  const rows: any[] = data ?? []

  const ids = Array.from(new Set(rows.map((r) => r.contact_id).filter(Boolean)))
  const names = new Map<string, string>()
  if (ids.length) {
    const { data: cs } = await supabase.from('contacts').select('id, display_name').in('id', ids)
    for (const c of (cs ?? []) as any[]) names.set(c.id, c.display_name ?? '')
  }

  const total = count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const qs = (p: number) => {
    const u = new URLSearchParams()
    if (f.status) u.set('status', f.status)
    if (f.from) u.set('from', f.from)
    if (f.to) u.set('to', f.to)
    if (f.q) u.set('q', f.q)
    u.set('page', String(p))
    return u.toString()
  }
  const exportQs = new URLSearchParams(Object.entries({ status: f.status, from: f.from, to: f.to, q: f.q }).filter(([, v]) => v)).toString()

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">{tx('messageHistory')}</h1>
          <p className="text-sm text-ink-muted mt-0.5">{tx('seeWhoWasMessagedWhat')}</p>
        </div>
        <a href={`/api/messaging/history/export${exportQs ? `?${exportQs}` : ''}`} className="btn btn-sm border border-surface-200">{tx('downloadCsv')}</a>
      </div>

      {sp.ok && <div className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sp.error}</div>}

      <form method="get" className="card p-3 flex flex-wrap items-end gap-3">
        <label className="text-xs text-ink-muted">{tx('search')}
          <input name="q" defaultValue={f.q} placeholder={tx('nameOrNumber')} className={`${input} block mt-1`} />
        </label>
        <label className="text-xs text-ink-muted">{tx('status')}
          <select name="status" defaultValue={f.status} className={`${input} block mt-1`}>
            <option value="">{tx('all')}</option>
            {HISTORY_STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
          </select>
        </label>
        <label className="text-xs text-ink-muted">{tx('from')}
          <input type="date" name="from" defaultValue={f.from} className={`${input} block mt-1`} />
        </label>
        <label className="text-xs text-ink-muted">{tx('to')}
          <input type="date" name="to" defaultValue={f.to} className={`${input} block mt-1`} />
        </label>
        <button type="submit" className="btn btn-primary btn-sm">{tx('filter')}</button>
        <a href="/messaging/history" className="text-xs underline pb-2">{tx('clear')}</a>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-muted border-b border-surface-200">
              <th className="p-3">{tx('date')}</th><th className="p-3">{tx('to')}</th><th className="p-3">{tx('message')}</th>
              <th className="p-3">{tx('status')}</th><th className="p-3">{tx('charged')}</th><th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-ink-faint">{tx('noMessagesMatch')}</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-surface-100 align-top">
                <td className="p-3 whitespace-nowrap text-xs">{new Date(r.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td className="p-3"><div>{names.get(r.contact_id) || tx('contact')}</div><div className="font-mono text-xs text-ink-faint">{r.recipient_e164}</div></td>
                <td className="p-3 max-w-xs"><p className="line-clamp-2 text-ink-muted">{r.body}</p>{String(r.idempotency_key ?? '').startsWith('auto:') && <span className="text-xs text-ink-faint">{tx('automatic')}</span>}</td>
                <td className="p-3">
                  <span className={`inline-block rounded px-2 py-0.5 text-xs ${TONE[r.status] ?? 'bg-gray-100 text-gray-700'}`}>{LABEL[r.status] ?? r.status}</span>
                  {r.status === 'failed' && r.failed_reason && <p className="text-xs text-red-700 mt-1 max-w-[14rem]">{r.failed_reason}</p>}
                </td>
                <td className="p-3 whitespace-nowrap">{r.charge_amount != null ? naira(Number(r.charge_amount)) : ''}</td>
                <td className="p-3">
                  {r.status === 'failed' && (
                    <form action={resendMessage}>
                      <input type="hidden" name="message_id" value={r.id} />
                      <button type="submit" className="text-xs underline">{tx('resend')}</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-ink-muted">
        <span>{total} {tx('message2')}{total === 1 ? '' : 's'} {tx('page')} {page} {tx('of')} {pages}</span>
        <span className="flex gap-3">
          {page > 1 && <a className="underline" href={`/messaging/history?${qs(page - 1)}`}>{tx('previous')}</a>}
          {page < pages && <a className="underline" href={`/messaging/history?${qs(page + 1)}`}>{tx('next')}</a>}
        </span>
      </div>
    </div>
  )
}
