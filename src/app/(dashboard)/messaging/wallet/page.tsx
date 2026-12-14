import { requireMessagingAdmin } from '@/lib/messaging/access'
import { getUsdToNgn } from '@/lib/messaging/fx'

const naira = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(n)

const dateTime = (s: string) =>
  new Date(s).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

const ENTRY_LABELS: Record<string, string> = {
  purchase: 'Top-up',
  deduction: 'Message sent',
  refund: 'Refund',
  adjustment: 'Adjustment',
  reversal: 'Reversal',
  expiry: 'Expired credit',
}

const PRICE_LABELS: Record<string, string> = {
  'sms|standard': 'SMS (up to 160 characters)',
  'sms|unicode': 'SMS with special characters (up to 70)',
  'whatsapp|utility': 'WhatsApp updates and reminders',
  'whatsapp|marketing': 'WhatsApp promotions',
}

function maskPhone(p: string) {
  return p.length > 7 ? `${p.slice(0, 4)}•••${p.slice(-3)}` : p
}

function statusTone(s: string) {
  if (s === 'delivered' || s === 'read') return 'bg-green-100 text-green-700'
  if (s === 'failed' || s === 'undelivered' || s === 'cancelled') return 'bg-red-100 text-red-700'
  return 'bg-amber-100 text-amber-700'
}

export default async function WalletPage() {
  const { supabase } = await requireMessagingAdmin()
  const rate = await getUsdToNgn()

  const [walletRes, ledgerRes, messagesRes, pricingRes] = await Promise.all([
    supabase.from('wallets').select('balance, low_balance_threshold, currency').eq('currency', 'NGN').maybeSingle(),
    supabase.from('wallet_ledger').select('id, entry_type, amount, balance_after, notes, created_at').order('created_at', { ascending: false }).limit(30),
    supabase.from('messages').select('id, channel, recipient_e164, status, charge_amount, failed_reason, created_at').order('created_at', { ascending: false }).limit(20),
    supabase.from('message_pricing').select('channel, segment_type, base_cost_usd, service_fee_usd, tax_pct').eq('country_code', 'NG').eq('is_active', true),
  ])

  const balance = Number(walletRes.data?.balance ?? 0)
  const threshold = Number(walletRes.data?.low_balance_threshold ?? 0)
  const low = threshold > 0 && balance <= threshold
  const ledger: any[] = ledgerRes.data ?? []
  const messages: any[] = messagesRes.data ?? []
  const prices: any[] = pricingRes.data ?? []

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink">Messaging wallet</h1>
        <p className="text-sm text-ink-muted mt-0.5">Prepaid credit for SMS and WhatsApp. This is separate from your school subscription.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="card p-4 md:col-span-1">
          <p className="text-xs text-ink-faint">Available balance</p>
          <p className="text-3xl font-bold text-ink mt-1">{naira(balance)}</p>
          {low && <p className="mt-2 text-xs text-amber-700">Balance is at or below your low-balance alert of {naira(threshold)}.</p>}
        </div>
        <div className="card p-4 md:col-span-2">
          <p className="text-sm font-semibold text-ink">Top up</p>
          <p className="text-sm text-ink-muted mt-1">
            Online top-up opens when wallet checkout is connected to the payment gateway. Credit is added to this balance the moment
            the payment is confirmed.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h2 className="font-semibold text-sm text-ink">What a message costs</h2></div>
        <div className="p-4 overflow-x-auto">
          {prices.length === 0 ? (
            <p className="text-sm text-ink-faint">Prices are not available right now.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ink-faint border-b border-surface-200"><th className="py-2">Message type</th><th className="py-2 text-right">Price each</th></tr></thead>
              <tbody>
                {prices.map((p) => {
                  const usd = (Number(p.base_cost_usd) + Number(p.service_fee_usd)) * (1 + Number(p.tax_pct) / 100)
                  const label = PRICE_LABELS[`${p.channel}|${p.segment_type}`] ?? `${p.channel} ${p.segment_type}`
                  return (
                    <tr key={`${p.channel}|${p.segment_type}`} className="border-b border-surface-100">
                      <td className="py-2">{label}</td>
                      <td className="py-2 text-right font-medium">{rate ? naira(Math.ceil(usd * rate)) : `$${usd.toFixed(4)}`}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <p className="text-xs text-ink-faint mt-2">
            {rate ? `Naira prices use today's exchange rate and are rounded up to the next naira.` : 'Naira prices appear once the exchange rate is available.'} A long message is charged per part.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card">
          <div className="card-header"><h2 className="font-semibold text-sm text-ink">Wallet history</h2></div>
          <div className="p-4 overflow-x-auto">
            {ledger.length === 0 ? (
              <p className="text-sm text-ink-faint">No wallet activity yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-ink-faint border-b border-surface-200"><th className="py-2">Date</th><th className="py-2">Type</th><th className="py-2 text-right">Amount</th><th className="py-2 text-right">Balance</th></tr></thead>
                <tbody>
                  {ledger.map((l) => (
                    <tr key={l.id} className="border-b border-surface-100">
                      <td className="py-2 text-xs">{dateTime(l.created_at)}</td>
                      <td className="py-2">{ENTRY_LABELS[l.entry_type] ?? l.entry_type}</td>
                      <td className={`py-2 text-right font-medium ${Number(l.amount) < 0 ? 'text-red-600' : 'text-green-700'}`}>{naira(Number(l.amount))}</td>
                      <td className="py-2 text-right">{naira(Number(l.balance_after))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="font-semibold text-sm text-ink">Recent messages</h2></div>
          <div className="p-4 overflow-x-auto">
            {messages.length === 0 ? (
              <p className="text-sm text-ink-faint">No messages sent yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-ink-faint border-b border-surface-200"><th className="py-2">Sent</th><th className="py-2">To</th><th className="py-2">Status</th><th className="py-2 text-right">Cost</th></tr></thead>
                <tbody>
                  {messages.map((m) => (
                    <tr key={m.id} className="border-b border-surface-100">
                      <td className="py-2 text-xs">{dateTime(m.created_at)}</td>
                      <td className="py-2 font-mono text-xs">{maskPhone(m.recipient_e164)}</td>
                      <td className="py-2">
                        <span className={`inline-block text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${statusTone(m.status)}`} title={m.failed_reason ?? ''}>{m.status}</span>
                      </td>
                      <td className="py-2 text-right">{m.charge_amount != null ? naira(Number(m.charge_amount)) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
