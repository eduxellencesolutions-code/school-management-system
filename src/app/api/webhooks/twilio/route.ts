// Twilio delivery-status callbacks for SMS we sent. Verifies Twilio's signature, then updates the message.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient } from '@/lib/auth/requestUser'
import { mapTwilioStatus, validateTwilioSignature } from '@/lib/messaging/providers/twilio'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const base = process.env.TWILIO_STATUS_CALLBACK_URL
  if (!authToken || !base) {
    console.error('[twilio webhook] TWILIO_AUTH_TOKEN or TWILIO_STATUS_CALLBACK_URL missing')
    return new NextResponse('Server misconfigured', { status: 500 })
  }

  const messageId = request.nextUrl.searchParams.get('mid') ?? ''
  if (!UUID.test(messageId)) return new NextResponse('Bad request', { status: 400 })

  const raw = await request.text()
  const params = new URLSearchParams(raw)
  const ok = validateTwilioSignature(`${base}?mid=${messageId}`, params, request.headers.get('x-twilio-signature'), authToken)
  if (!ok) {
    console.warn('[twilio webhook] invalid signature')
    return new NextResponse('Invalid signature', { status: 403 })
  }

  const sid = params.get('MessageSid') ?? params.get('SmsSid') ?? ''
  const status = mapTwilioStatus(params.get('MessageStatus') ?? params.get('SmsStatus') ?? '')
  if (!status) return NextResponse.json({ received: true })

  const errorCode = params.get('ErrorCode')
  const admin: any = getServiceClient()
  const { error } = await admin.rpc('finalize_message', {
    p_message_id: messageId,
    p_status: status,
    p_provider: 'twilio',
    p_provider_reference: sid || null,
    p_failed_reason: status === 'failed' || status === 'undelivered' ? `Twilio ${errorCode ?? 'error'}` : null,
    p_provider_response: { status: params.get('MessageStatus'), error_code: errorCode },
    p_event_type: params.get('MessageStatus') ?? status,
    p_provider_time: null,
  })
  if (error) {
    console.error('[twilio webhook] finalize failed:', error.message)
    return NextResponse.json({ received: false }, { status: 500 })
  }
  return NextResponse.json({ received: true })
}
