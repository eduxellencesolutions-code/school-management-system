// Eudor delivery reports. Protected by a shared secret in the URL (Eudor documents no signature yet).
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient } from '@/lib/auth/requestUser'
import { parseEudorWebhook, verifyEudorWebhookSecret } from '@/lib/messaging/providers/eudor'

export async function POST(request: NextRequest) {
  if (!verifyEudorWebhookSecret(request.nextUrl.searchParams.get('s'))) return new NextResponse('Forbidden', { status: 403 })

  const payload = await request.json().catch(() => null)
  const hook = parseEudorWebhook(payload)
  if (!hook) return NextResponse.json({ received: true, ignored: true })

  const phone = '+' + hook.recipient.replace(/\D/g, '')
  const admin: any = getServiceClient()
  const { data: msg } = await admin.from('messages').select('id')
    .eq('provider_reference', hook.requestId).eq('recipient_e164', phone).maybeSingle()

  // Not found yet (report arrived before we saved the request id): 503 makes Eudor retry.
  if (!msg) return new NextResponse('Message not found yet', { status: 503 })

  const failed = hook.status === 'failed' || hook.status === 'expired'
  const t = hook.timestamp ? new Date(hook.timestamp) : null
  const { error } = await admin.rpc('finalize_message', {
    p_message_id: msg.id,
    p_status: failed ? 'failed' : hook.status,
    p_provider: 'eudor',
    p_provider_reference: hook.requestId,
    p_failed_reason: failed ? 'Eudor ' + (hook.errorCode ?? hook.status) : null,
    p_provider_response: { request_id: hook.requestId, status: hook.status, error_code: hook.errorCode },
    p_event_type: hook.status,
    p_provider_time: t && !isNaN(t.getTime()) ? t.toISOString() : null,
  })
  if (error) {
    console.error('[eudor webhook] finalize failed:', error.message)
    return new NextResponse('Error', { status: 500 })
  }
  return NextResponse.json({ received: true })
}