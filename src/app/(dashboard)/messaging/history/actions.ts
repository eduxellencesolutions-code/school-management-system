'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireMessagingAdmin } from '@/lib/messaging/access'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { analyseSms, MAX_SEGMENTS } from '@/lib/messaging/sms'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'
import { dispatchQueuedMessages, nigeriaRouteReady } from '@/lib/messaging/dispatch'

const BASE = '/messaging/history'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function finish(kind: 'ok' | 'error', message: string): never {
  revalidatePath(BASE)
  redirect(`${BASE}?${kind}=${encodeURIComponent(message)}`)
}

export async function resendMessage(formData: FormData) {
  const { supabase, orgId, userId } = await requireMessagingAdmin()
  const id = String(formData.get('message_id') ?? '')
  if (!UUID.test(id)) finish('error', 'Message not found.')

  const { data: m } = await (supabase as any)
    .from('messages')
    .select('id, contact_id, channel, status, body, purpose, recipient_e164')
    .eq('id', id)
    .eq('organization_id', orgId)
    .maybeSingle()

  if (!m || m.status !== 'failed' || m.channel !== 'sms' || !m.contact_id || !m.body) finish('error', 'Only failed text messages can be resent.')
  if (!twilioConfigured()) finish('error', 'Messaging is not connected yet.')
  if (String(m.recipient_e164).startsWith('+234') && !nigeriaRouteReady()) finish('error', 'Nigerian numbers are not connected yet.')

  const rate = await getUsdToNgn()
  if (!rate) finish('error', 'The exchange rate is unavailable right now. Try again shortly.')

  const sms = analyseSms(String(m.body))
  if (sms.segments > MAX_SEGMENTS) finish('error', 'This message is too long to resend.')

  const admin: any = messagingAdminClient()
  const { data, error } = await admin.rpc('queue_message', {
    p_org: orgId,
    p_user: userId,
    p_channel: 'sms',
    p_contact_id: m.contact_id,
    p_body: m.body,
    p_purpose: m.purpose,
    p_segment_type: sms.segmentType,
    p_segments: sms.segments,
    p_idempotency_key: `resend:${m.id}`,
    p_usd_to_ngn: rate,
    p_template_name: null,
  })
  if (error || !data) finish('error', 'Could not resend the message.')
  if (!data.ok) {
    const map: Record<string, string> = {
      insufficient_balance: 'Not enough wallet balance to resend.',
      consent_required: 'This contact has not given consent for this type of message.',
      suppressed: 'This contact has opted out.',
    }
    finish('error', map[String(data.error)] ?? 'The message could not be resent.')
  }
  if (data.duplicate) finish('error', 'This message was already resent.')

  await dispatchQueuedMessages(5)
  finish('ok', 'Message resent.')
}
