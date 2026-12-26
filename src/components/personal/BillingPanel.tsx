type Loose = { from: (t: string) => any; rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

const SYMBOL: Record<string, string> = { NGN: '\u20a6', USD: '$' }

export default async function BillingPanel({ c, kind }: { c: Loose; kind: 'solo_lecturer' | 'student' }) {
  const { data: opts } = await c.rpc('get_personal_price_options')
  const { data: ents } = await c.from('personal_entitlements').select('id, period_key, period_label, amount, currency, granted_at, status').order('granted_at', { ascending: false })
  const unit = kind === 'solo_lecturer' ? 'term' : 'semester'
  const what = kind === 'solo_lecturer' ? 'result reports for one term' : 'GPA and CGPA reports for one semester'
  const price = opts?.available ? `${SYMBOL[opts.currency] ?? ''}${Number(opts.price.charge).toLocaleString()} per ${unit}` : null

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div>
        <h1 className="page-title">Billing and payments</h1>
        <p className="page-subtitle">Setting up, entering scores and previewing calculations are free. You pay when you generate {what}.</p>
      </div>
      <div className="card p-5 text-sm flex flex-col gap-2">
        <p className="font-semibold text-ink">{price ?? 'Price not available yet'}</p>
        {!opts?.available && opts?.billing?.message && <p className="text-ink-muted">{opts.billing.message}</p>}
        {!opts?.available && opts?.message && <p className="text-ink-muted">{opts.message}</p>}
        <ul className="list-disc list-inside text-ink-muted text-xs flex flex-col gap-0.5">
          <li>One payment covers one {unit}.</li>
          <li>After you have paid, you can regenerate that {unit}&apos;s report as often as you need at no extra charge. Every version is kept and dated.</li>
          <li>A new {unit} needs a new payment. You can view and download reports you have already paid for.</li>
        </ul>
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-sm text-ink mb-3">Paid periods</h2>
        <ul className="text-sm flex flex-col gap-1">
          {((ents ?? []) as any[]).map(e => (
            <li key={e.id}>{e.period_label ?? e.period_key.slice(0, 8)}: {SYMBOL[e.currency] ?? ''}{Number(e.amount).toLocaleString()} paid on {new Date(e.granted_at).toLocaleDateString('en-NG')}{e.status === 'revoked' ? ' (revoked)' : ''}</li>
          ))}
          {((ents ?? []) as any[]).length === 0 && <li className="text-ink-faint">No payments yet.</li>}
        </ul>
      </div>
    </div>
  )
}