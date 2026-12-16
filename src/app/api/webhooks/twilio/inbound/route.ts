// Replies sent to our Twilio number. A STOP-style reply blocks that phone number. Verifies Twilio's signature first.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { validateTwilioSignature } from '@/lib/messaging/providers/twilio'

const STOP_WORDS = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT'])
const EMPTY = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>'
const xml = (status = 200) => new NextResponse(EMPTY, { status, headers: { 'Content-Type': 'text/xml' } })

export async function POST(request: NextRequest) {
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const url = process.env.TWILIO_INBOUND_CALLBACK_URL
  if (!authToken || !url) {
    console.error('[twilio inbound] TWILIO_AUTH_TOKEN or TWILIO_INBOUND_CALLBACK_URL missing')
    return new NextResponse('Server misconfigured', { status: 500 })
  }

  const params = new URLSearchParams(await request.text())
  if (!validateTwilioSignature(url, params, request.headers.get('x-twilio-signature'), authToken)) {
    console.warn('[twilio inbound] invalid signature')
    return new NextResponse('Invalid signature', { status: 403 })
  }

  const word = (params.get('Body') ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '')
  const from = (params.get('From') ?? '').replace(/^whatsapp:/i, '').trim()
  if (STOP_WORDS.has(word) && /^\+\d{8,15}$/.test(from)) {
    const { error } = await (messagingAdminClient() as any).rpc('opt_out_by_phone', { p_phone: from, p_source: 'sms_reply' })
    if (error) {
      console.error('[twilio inbound] opt-out failed:', error.message)
      return xml(500)
    }
  }
  return xml()
}
