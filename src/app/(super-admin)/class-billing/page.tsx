import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { recordAdjustment } from './actions'

export const dynamic = 'force-dynamic'

const ENTRY: Record<string, string> = {
  invoice: 'Invoice issued',
  payment: 'Payment confirmed',
  credit_allocation: 'Class unlocked',
  refund: 'Refund',
  adjustment: 'Adjustment',
}
const fmt = (n: unknown) => Number(n ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default async function ClassBillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '')
  const orgId = one('org')
  const q = one('q').trim()
  const termParam = one('term')
  const error = one('error')
  const done = one('done')

  const supabase: any = await createClient()

  if (!orgId) {
    let query = supabase.from('organizations').select('id, name').eq('type', 'school').order('name').limit(25)
    if (q) query = query.ilike('name', `%${q}%`)
    const { data: orgs } = await query
    return (
      <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-5">
        <div>
          <h1 className="page-title">Class billing: refunds and adjustments</h1>
          <p className="page-subtitle">Find a school to view its result-generation billing ledger and record a refund or adjustment.</p>
        </div>
        <form className="flex gap-2" action="/class-billing" method="get">
          <input name="q" defaultValue={q} placeholder="Search school name" className="input flex-1" />
          <button className="btn-primary btn" type="submit">Search</button>
        </form>
        <div className="card divide-y divide-surface-100">
          {(orgs ?? []).length === 0 && <p className="p-4 text-sm text-ink-muted">No school found.</p>}
          {(orgs ?? []).map((o: any) => (
            <Link key={o.id} href={`/class-billing?org=${o.id}`} className="block p-3 text-sm hover:bg-surface-50">{o.name}</Link>
          ))}
        </div>
      </div>
    )
  }

  const { data: org } = await supabase.from('organizations').select('id, name').eq('id', orgId).single()
  const [{ data: ledgerRows }, { data: accts }, { data: ents }] = await Promise.all([
    supabase
      .from('result_billing_ledger')
      .select('id, term_id, entry_type, amount_usd, amount_local, currency, gateway_reference, note, created_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('school_term_billing_accounts').select('term_id, is_founding, founding_flat_local').eq('organization_id', orgId),
    supabase.from('class_result_entitlements').select('group_id, term_id, status, covered_via').eq('organization_id', orgId),
  ])
  const ledger = (ledgerRows ?? []) as any[]
  const accounts = (accts ?? []) as any[]
  const entitlements = (ents ?? []) as any[]

  const termIds = Array.from(new Set<string>([...ledger.map((l) => l.term_id), ...accounts.map((a) => a.term_id), ...entitlements.map((e) => e.term_id)]))
  const groupIds = Array.from(new Set<string>(entitlements.map((e) => e.group_id)))
  const [{ data: terms }, { data: groups }] = await Promise.all([
    termIds.length ? supabase.from('terms').select('id, name').in('id', termIds) : Promise.resolve({ data: [] }),
    groupIds.length ? supabase.from('groups').select('id, name').in('id', groupIds) : Promise.resolve({ data: [] }),
  ])
  const tName = new Map<string, string>((terms ?? []).map((t: any) => [t.id, t.name]))
  const gName = new Map<string, string>((groups ?? []).map((g: any) => [g.id, g.name]))

  const activeTerm = termParam && termIds.includes(termParam) ? termParam : termIds[0] ?? ''
  const netPaid = ledger
    .filter((l) => l.term_id === activeTerm)
    .reduce((n, l) => n + (l.entry_type === 'payment' || l.entry_type === 'adjustment' ? Number(l.amount_usd) : l.entry_type === 'refund' ? -Number(l.amount_usd) : 0), 0)
  const account = accounts.find((a) => a.term_id === activeTerm)
  const classes = entitlements.filter((e) => e.term_id === activeTerm)

  let billedCount = 0
  if (activeTerm) {
    const { count } = await supabase
      .from('result_billed_students')
      .select('learner_id', { count: 'exact', head: true })
      .eq('organization_id', orgId)
      .eq('term_id', activeTerm)
    billedCount = count ?? 0
  }

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{org?.name ?? 'School'}: class billing</h1>
          <p className="page-subtitle">Ledger entries cannot be edited or deleted. Corrections are recorded as new refund or adjustment entries.</p>
        </div>
        <Link href="/class-billing" className="btn btn-secondary">Back to search</Link>
      </div>

      {error && <div className="card p-3 text-sm text-red-600">{error}</div>}
      {done && <div className="card p-3 text-sm text-green-700">The entry was recorded and added to the audit log.</div>}

      {termIds.length === 0 ? (
        <div className="card p-4 text-sm text-ink-muted">This school has no class billing activity yet.</div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {termIds.map((id) => (
              <Link
                key={id}
                href={`/class-billing?org=${orgId}&term=${id}`}
                className={`btn ${id === activeTerm ? 'btn-primary' : 'btn-secondary'}`}
              >
                {tName.get(id) ?? 'Term'}
              </Link>
            ))}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="stat-card"><div className="stat-value">${fmt(netPaid)}</div><div className="stat-label">Net paid this term (USD)</div></div>
            <div className="stat-card"><div className="stat-value">{billedCount}</div><div className="stat-label">Unique students billed</div></div>
            <div className="stat-card"><div className="stat-value">{classes.length}</div><div className="stat-label">Classes on record</div></div>
            <div className="stat-card"><div className="stat-value">{account?.is_founding ? 'Yes' : 'No'}</div><div className="stat-label">Founding 500 term</div></div>
          </div>

          <div className="card p-4 space-y-3">
            <h2 className="font-semibold text-sm">Record a refund or adjustment</h2>
            <p className="text-xs text-ink-muted">
              A refund lowers the school&apos;s paid credit for this term. Refund the money in the payment gateway first. Classes that are already unlocked stay unlocked. An adjustment can be positive (extra credit) or negative (write-off).
            </p>
            <form action={recordAdjustment} className="grid gap-3 md:grid-cols-2">
              <input type="hidden" name="org" value={orgId} />
              <label className="text-sm space-y-1">
                <span className="block text-ink-muted">Term</span>
                <select name="term" defaultValue={activeTerm} className="input w-full">
                  {termIds.map((id) => <option key={id} value={id}>{tName.get(id) ?? id}</option>)}
                </select>
              </label>
              <label className="text-sm space-y-1">
                <span className="block text-ink-muted">Type</span>
                <select name="type" defaultValue="refund" className="input w-full">
                  <option value="refund">Refund (enter a positive amount)</option>
                  <option value="adjustment">Adjustment (positive or negative)</option>
                </select>
              </label>
              <label className="text-sm space-y-1">
                <span className="block text-ink-muted">Amount in USD</span>
                <input name="amount" type="number" step="0.01" required className="input w-full" />
              </label>
              <label className="text-sm space-y-1">
                <span className="block text-ink-muted">Reason (at least 10 characters)</span>
                <input name="note" required minLength={10} className="input w-full" />
              </label>
              <label className="text-sm flex items-center gap-2 md:col-span-2">
                <input type="checkbox" name="confirm" />
                <span>For a refund: I have refunded this amount to the school in the payment gateway.</span>
              </label>
              <div className="md:col-span-2">
                <button type="submit" className="btn-primary btn">Record entry</button>
              </div>
            </form>
          </div>

          <div className="card overflow-x-auto">
            <div className="p-3 border-b border-surface-200"><h2 className="font-semibold text-sm">Classes this term</h2></div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-200"><th className="p-3">Class</th><th className="p-3">Status</th><th className="p-3">Unlocked by</th></tr></thead>
              <tbody>
                {classes.length === 0 && <tr><td colSpan={3} className="p-4 text-center text-ink-faint">No classes on record.</td></tr>}
                {classes.map((c, i) => (
                  <tr key={i} className="border-b border-surface-100">
                    <td className="p-3">{gName.get(c.group_id) ?? 'Class'}</td>
                    <td className="p-3">{c.status}</td>
                    <td className="p-3">{c.covered_via === 'payment' ? 'Payment' : c.covered_via === 'existing_credit' ? 'Existing credit' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card overflow-x-auto">
            <div className="p-3 border-b border-surface-200"><h2 className="font-semibold text-sm">Billing ledger</h2></div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-muted border-b border-surface-200">
                  <th className="p-3">Date</th><th className="p-3">Term</th><th className="p-3">Event</th><th className="p-3">USD</th>
                  <th className="p-3">Local amount</th><th className="p-3">Reference</th><th className="p-3">Note</th>
                </tr>
              </thead>
              <tbody>
                {ledger.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-ink-faint">No entries.</td></tr>}
                {ledger.map((l) => (
                  <tr key={l.id} className="border-b border-surface-100">
                    <td className="p-3 whitespace-nowrap text-xs">{new Date(l.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td className="p-3">{tName.get(l.term_id) ?? ''}</td>
                    <td className="p-3">{ENTRY[l.entry_type] ?? l.entry_type}</td>
                    <td className="p-3">{fmt(l.amount_usd)}</td>
                    <td className="p-3">{l.amount_local != null ? `${l.currency ?? ''} ${fmt(l.amount_local)}` : ''}</td>
                    <td className="p-3 text-xs">{l.gateway_reference ?? ''}</td>
                    <td className="p-3 text-xs">{l.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}