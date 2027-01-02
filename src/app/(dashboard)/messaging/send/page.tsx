import { randomUUID } from 'node:crypto'
import { getTranslations } from 'next-intl/server'
import { requireMessagingAdmin } from '@/lib/messaging/access'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { loadGroups, loadRecipients } from '@/lib/messaging/recipients'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'
import { nigeriaRouteReady } from '@/lib/messaging/dispatch'
import ComposeForm from './ComposeForm'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

function priceMap(rows: any[] | null) {
  const out: { standard?: number; unicode?: number } = {}
  for (const r of rows ?? []) {
    if (r.channel === 'sms' && (r.segment_type === 'standard' || r.segment_type === 'unicode')) {
      out[r.segment_type as 'standard' | 'unicode'] = Number(r.price_usd)
    }
  }
  return out
}

export default async function SendMessagePage() {
  const t = await getTranslations('messagingSendPage')
  const { supabase, orgId } = await requireMessagingAdmin()

  const [recipients, groups, walletRes, ngRes, intlRes, rate, orgRes] = await Promise.all([
    loadRecipients(orgId, { limit: 2000 }),
    loadGroups(orgId),
    supabase.from('wallets').select('balance').eq('currency', 'NGN').maybeSingle(),
    (supabase as any).rpc('get_message_prices', { p_country: 'NG' }),
    (supabase as any).rpc('get_message_prices', { p_country: '*' }),
    getUsdToNgn(),
    (supabase as any).from('organizations').select('name, school_name').eq('id', orgId).maybeSingle(),
  ])

  const schoolName = String(orgRes.data?.school_name || orgRes.data?.name || '')

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-ink">{t('title')}</h1>
        <p className="text-sm text-ink-muted mt-0.5">{t('subtitle')}</p>
      </div>
      <ComposeForm
        contacts={recipients.rows}
        groups={groups}
        balance={Number(walletRes.data?.balance ?? 0)}
        rate={rate}
        prices={{ ng: priceMap(ngRes.data), intl: priceMap(intlRes.data) }}
        schoolName={schoolName}
        batchId={randomUUID()}
        ready={twilioConfigured()}
        nigeriaReady={nigeriaRouteReady()}
      />
    </div>
  )
}