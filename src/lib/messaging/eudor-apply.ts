// Server-only. Applies one Eudor delivery status to our message, using the same rules as the webhook.
import type { EudorWebhook } from '@/lib/messaging/providers/eudor'

export async function applyEudorStatus(admin: any, hook: EudorWebhook): Promise<'applied' | 'not_found' | 'error'> {
  const phone = '+' + hook.recipient.replace(/\D/g, '')
  const { data: msg } = await admin.from('messages').select('id')
    .eq('provider_reference', hook.requestId).eq('recipient_e164', phone).maybeSingle()
  if (!msg) return 'not_found'

  const failed = hook.status === 'failed' || hook.status === 'expired'
  const t = hook.timestamp ? new Date(hook.timestamp) : null
  const { error } = await admin.rpc('finalize_message', {
    p_message_id: msg.id,
    p_status: failed ? 'failed' : hook.status,
    p_provider: 'eudor',
    p_provider_reference: hook.requestId,
    p_failed_reason: failed ? 'Eudor ' + (hook.errorCode ?? hook.status) : null,
    p_provider_response: { request_id: hook.requestId, status: hook.status, error_code: hook.errorCode, source: 'poll' },
    p_event_type: hook.status,
    p_provider_time: t && !isNaN(t.getTime()) ? t.toISOString() : null,
  })
  return error ? 'error' : 'applied'
}