// Server-only. Sends queued Nigerian SMS through Eudor. Does nothing unless EUDOR_ENABLED=true.
import { getServiceClient } from '@/lib/auth/requestUser'
import { analyseSms } from '@/lib/messaging/sms'
import { fillAccessCode } from '@/lib/messaging/result-codes'
import { eudorConfigured, eudorRefId, sendEudorSms } from '@/lib/messaging/providers/eudor'

const PROMO = new Set(['marketing', 'general'])

export interface EudorSummary { claimed: number; submitted: number; requeued: number; failed: number }

export function eudorEnabled(): boolean {
  return process.env.EUDOR_ENABLED === 'true' && eudorConfigured()
}

async function pickSender(admin: any, orgId: string | null, promo: boolean): Promise<string | null> {
  const platform = process.env.EUDOR_PLATFORM_SENDER_ID || null
  if (!orgId) return platform
  const want = promo ? ['promotional', 'both'] : ['transactional', 'both']
  const { data } = await admin.from('messaging_sender_ids').select('sender_id')
    .eq('organization_id', orgId).eq('provider_key', 'eudor').eq('status', 'approved').in('classification', want).limit(1)
  const own = data?.[0]?.sender_id as string | undefined
  if (own) return own
  return process.env.EUDOR_ALLOW_PLATFORM_FALLBACK === 'true' ? platform : null
}

async function senderLabel(admin: any, orgId: string | null, userId: string | null): Promise<string | null> {
  const raw = orgId
    ? (await admin.from('organizations').select('name').eq('id', orgId).maybeSingle()).data?.name
    : userId ? (await admin.from('users').select('name').eq('id', userId).maybeSingle()).data?.name : null
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim()
  if (!name) return null
  return name.length > 24 ? name.slice(0, 23).trimEnd() + '.' : name
}
export async function dispatchEudorMessages(limit = 25): Promise<EudorSummary> {
  const s: EudorSummary = { claimed: 0, submitted: 0, requeued: 0, failed: 0 }
  if (!eudorEnabled()) return s
  const admin: any = getServiceClient()
  const { data, error } = await admin.rpc('claim_queued_messages_ng', { p_limit: limit })
  if (error) { console.error('[eudor dispatch] claim failed:', error.message); return s }

  const fail = async (id: string, reason: string, response: unknown, event: string) => {
    await admin.rpc('finalize_message', {
      p_message_id: id, p_status: 'failed', p_provider: 'eudor', p_provider_reference: null,
      p_failed_reason: reason, p_provider_response: response ?? {}, p_event_type: event, p_provider_time: null,
    })
    s.failed++
  }

  const handle = async (m: any) => {
    s.claimed++
    const promo = PROMO.has(String(m.r_purpose ?? ''))
    const sender = await pickSender(admin, m.r_org_id ?? null, promo)
    const viaPlatform = !!sender && sender === (process.env.EUDOR_PLATFORM_SENDER_ID || null)
    if (!sender) return fail(m.r_message_id, 'No approved sender ID for this school yet', {}, 'no_sender_id')

    let body = String(m.r_body ?? '')
    const filled = await fillAccessCode(admin, m.r_message_id, body)
    if (!filled.ok) return fail(m.r_message_id, filled.reason, {}, 'code_unavailable')
    body = filled.body
    if (viaPlatform) {
      const who = await senderLabel(admin, m.r_org_id ?? null, m.r_owner_user_id ?? null)
      if (who) body = 'From ' + who + ': ' + body
    }
    const result = await sendEudorSms({
      refId: eudorRefId(m.r_message_id), senderId: sender, to: [String(m.r_to)], body,
      unicode: analyseSms(body).encoding === 'unicode', category: promo ? 'promotional' : 'transactional',
    })

    if (result.ok || result.duplicate) {
      await admin.rpc('finalize_message', {
        p_message_id: m.r_message_id, p_status: 'submitted', p_provider: 'eudor', p_provider_reference: result.requestId ?? null,
        p_failed_reason: null,
        p_provider_response: { request_id: result.requestId, ref_id: eudorRefId(m.r_message_id), units: result.units, message_count: result.messageCount, duplicate: result.duplicate },
        p_event_type: result.duplicate ? 'duplicate_ref_id' : 'submitted', p_provider_time: null,
      })
      s.submitted++
    } else if (result.transient) {
      await admin.rpc('release_message_for_retry', { p_message_id: m.r_message_id, p_error: result.error ?? 'temporary error', p_delay_seconds: 120 })
      s.requeued++
    } else {
      await fail(m.r_message_id, 'Eudor: ' + (result.error ?? 'rejected'), { error: result.error, http: result.httpStatus }, 'rejected')
    }
  }

  const rows = (data ?? []) as any[]
  for (let i = 0; i < rows.length; i += 5) await Promise.all(rows.slice(i, i + 5).map(handle))
  return s
}