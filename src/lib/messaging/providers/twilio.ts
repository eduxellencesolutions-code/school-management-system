// Twilio SMS sender and webhook signature check. Server-only. No SDK: plain REST calls.
import crypto from 'node:crypto'

export interface TwilioSendResult {
  ok: boolean
  sid?: string
  status?: string
  error?: string
  errorCode?: number
  transient?: boolean
}

export function twilioConfigured(): boolean {
  return !!(
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    (process.env.TWILIO_MESSAGING_SERVICE_SID || process.env.TWILIO_SMS_FROM) &&
    process.env.TWILIO_STATUS_CALLBACK_URL
  )
}

export async function sendTwilioSms(args: { to: string; body: string; messageId: string }): Promise<TwilioSendResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID!
  const token = process.env.TWILIO_AUTH_TOKEN!

  const form = new URLSearchParams()
  form.set('To', args.to)
  form.set('Body', args.body)
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) form.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID)
  else form.set('From', process.env.TWILIO_SMS_FROM!)
  form.set('StatusCallback', `${process.env.TWILIO_STATUS_CALLBACK_URL}?mid=${args.messageId}`)

  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(15_000),
    })
    const json: any = await res.json().catch(() => ({}))
    if (res.ok && json.sid) return { ok: true, sid: json.sid, status: json.status }

    const transient = res.status >= 500 || res.status === 429
    return {
      ok: false,
      error: String(json.message ?? `Twilio error ${res.status}`).slice(0, 200),
      errorCode: typeof json.code === 'number' ? json.code : undefined,
      transient,
    }
  } catch (e: any) {
    return { ok: false, error: String(e?.name === 'TimeoutError' ? 'Twilio did not respond in time' : e?.message ?? 'network error').slice(0, 200), transient: true }
  }
}

// Twilio signs each webhook: HMAC-SHA1 of the full URL followed by every POST parameter (sorted by name, name then value),
// using the account's auth token, base64 encoded, sent in the X-Twilio-Signature header.
export function validateTwilioSignature(url: string, params: URLSearchParams, signature: string | null, authToken: string): boolean {
  if (!signature || !authToken) return false
  const keys = Array.from(new Set(Array.from(params.keys()))).sort()
  let data = url
  for (const k of keys) for (const v of params.getAll(k)) data += k + v
  const expected = crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64')
  const a = Buffer.from(expected)
  const b = Buffer.from(signature)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// Twilio message status -> our message_status
export function mapTwilioStatus(status: string): 'submitted' | 'sent' | 'delivered' | 'read' | 'undelivered' | 'failed' | null {
  switch (status) {
    case 'accepted':
    case 'queued':
    case 'sending':
    case 'scheduled':
      return 'submitted'
    case 'sent': return 'sent'
    case 'delivered': return 'delivered'
    case 'read': return 'read'
    case 'undelivered': return 'undelivered'
    case 'failed': return 'failed'
    default: return null
  }
}
