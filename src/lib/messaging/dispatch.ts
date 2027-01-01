// Sends queued messages. Server-only. Called right after a send is queued, and by a daily sweep.
import { getServiceClient } from '@/lib/auth/requestUser'
import { sendTwilioSms, twilioConfigured } from '@/lib/messaging/providers/twilio'
import { dispatchEudorMessages } from '@/lib/messaging/dispatch-eudor'
import { fillAccessCode } from '@/lib/messaging/result-codes'

export function nigeriaRouteReady(): boolean {
  return process.env.TWILIO_ENABLE_NIGERIA === 'true'
}

export interface DispatchSummary {
  configured: boolean
  claimed: number
  submitted: number
  requeued: number
  failed: number
}

export async function dispatchQueuedMessages(limit = 25): Promise<DispatchSummary> {
  const summary: DispatchSummary = { configured: twilioConfigured(), claimed: 0, submitted: 0, requeued: 0, failed: 0 }
  const eu = await dispatchEudorMessages(limit)
    summary.claimed += eu.claimed
    summary.submitted += eu.submitted
    summary.requeued += eu.requeued
    summary.failed += eu.failed
    if (!summary.configured) return summary

  const admin: any = getServiceClient()
  // Nigerian numbers stay queued until a Nigerian route (Termii) is connected, unless Twilio is explicitly allowed for them.
  const excludeNigeria = process.env.TWILIO_ENABLE_NIGERIA !== 'true'

  const { data, error } = await admin.rpc('claim_queued_messages', { p_limit: limit, p_exclude_nigeria: excludeNigeria })
  if (error) {
    console.error('[dispatch] claim failed:', error.message)
    return summary
  }

  const handle = async (m: any) => {
    summary.claimed++

    if (m.r_channel !== 'sms') {
      await admin.rpc('finalize_message', {
        p_message_id: m.r_message_id, p_status: 'failed', p_provider: null, p_provider_reference: null,
        p_failed_reason: 'This channel is not enabled yet', p_provider_response: {}, p_event_type: 'unsupported_channel', p_provider_time: null,
      })
      summary.failed++
      return
    }

    const filled = await fillAccessCode(admin, m.r_message_id, String(m.r_body ?? ''))
    if (!filled.ok) {
      await admin.rpc('finalize_message', {
        p_message_id: m.r_message_id, p_status: 'failed', p_provider: 'twilio', p_provider_reference: null,
        p_failed_reason: filled.reason, p_provider_response: {}, p_event_type: 'code_unavailable', p_provider_time: null,
      })
      summary.failed++
      return
    }
    const result = await sendTwilioSms({ to: m.r_to, body: filled.body, messageId: m.r_message_id })

    if (result.ok) {
      await admin.rpc('finalize_message', {
        p_message_id: m.r_message_id, p_status: 'submitted', p_provider: 'twilio', p_provider_reference: result.sid,
        p_failed_reason: null, p_provider_response: { sid: result.sid, status: result.status }, p_event_type: 'submitted', p_provider_time: null,
      })
      summary.submitted++
    } else if (result.transient) {
      await admin.rpc('release_message_for_retry', { p_message_id: m.r_message_id, p_error: result.error ?? 'temporary error', p_delay_seconds: 120 })
      summary.requeued++
    } else {
      // 21610: the person replied STOP to Twilio. Remember it so no school pays to message them again.
      if (result.errorCode === 21610 && m.r_to) await admin.rpc('opt_out_by_phone', { p_phone: m.r_to, p_source: 'twilio_21610' })
      await admin.rpc('finalize_message', {
        p_message_id: m.r_message_id, p_status: 'failed', p_provider: 'twilio', p_provider_reference: null,
        p_failed_reason: result.errorCode ? `Twilio ${result.errorCode}: ${result.error}` : result.error ?? 'rejected',
        p_provider_response: { error: result.error, code: result.errorCode }, p_event_type: 'rejected', p_provider_time: null,
      })
      summary.failed++
    }
  }

  const rows = (data ?? []) as any[]
  for (let i = 0; i < rows.length; i += 5) {
    await Promise.all(rows.slice(i, i + 5).map(handle))
  }
  return summary
}
