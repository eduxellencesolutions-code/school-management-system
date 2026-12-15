import { randomUUID } from 'node:crypto'
import { requireMessagingAdmin } from '@/lib/messaging/access'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'
import { nigeriaRouteReady } from '@/lib/messaging/dispatch'
import ComposeForm from './ComposeForm'

export const dynamic = 'force-dynamic'

function priceMap(rows: any[] | null) {
  const out: { standard?: number; unicode?: number } = {}
  for (const r of rows ?? []) {
    if (r.channel === 'sms' && (r.segment_type === 'standard' || r.segment_type === 'unicode')) out[r.segment_type as 'standard' | 'unicode'] = Number(r.price_usd)
  }
  return out
}

export default async function SendMessagePage() {
  const { supabase } = await requireMessagingAdmin()

  const [contactsRes, walletRes, ngRes, intlRes, rate] = await Promise.all([
    supabase.from('contacts').select('id, display_name, first_name, phone_e164, contact_type').eq('is_active', true).order('display_name').limit(500),
    supabase.from('wallets').select('balance').eq('currency', 'NGN').maybeSingle(),
    (supabase as any).rpc('get_message_prices', { p_country: 'NG' }),
    (supabase as any).rpc('get_message_prices', { p_country: '*' }),
    getUsdToNgn(),
  ])

  const contacts = ((contactsRes.data ?? []) as any[]).map((c) => ({
    id: c.id as string,
    name: (c.display_name || c.first_name || 'Contact') as string,
    phone: c.phone_e164 as string,
    type: c.contact_type as string,
  }))

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink">Send message</h1>
        <p className="text-sm text-ink-muted mt-0.5">Send an SMS to your saved contacts. Each message is charged to your messaging wallet.</p>
      </div>
      <ComposeForm
        contacts={contacts}
        balance={Number(walletRes.data?.balance ?? 0)}
        rate={rate}
        prices={{ ng: priceMap(ngRes.data), intl: priceMap(intlRes.data) }}
        batchId={randomUUID()}
        ready={twilioConfigured()}
        nigeriaReady={nigeriaRouteReady()}
      />
    </div>
  )
}
