// Server-only. Eudor Bulk SMS API v1.1 client. Never import from client components.
import { createHash, timingSafeEqual } from 'crypto'

export type EudorCategory = 'transactional' | 'promotional'

export interface EudorSendInput {
  refId: string
  senderId: string
  to: string[]
  body: string
  unicode: boolean
  category: EudorCategory
  scheduleIso?: string | null
}

export interface EudorSendResult {
  ok: boolean
  duplicate: boolean
  transient: boolean
  httpStatus: number
  requestId?: string
  messageCount?: number
  recipientCount?: number
  units?: number
  error?: string
  raw: unknown
}

export function eudorConfigured(): boolean {
  return !!process.env.EUDOR_API_KEY && !!process.env.EUDOR_BASE_URL
}

// Deterministic, 15 characters (Eudor's maximum): the same message always gets the same ref_id.
export function eudorRefId(messageId: string): string {
  return 'E' + createHash('sha256').update(messageId).digest('hex').slice(0, 14)
}

async function call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; json: any }> {
  const key = process.env.EUDOR_API_KEY
  const base = (process.env.EUDOR_BASE_URL ?? '').replace(/\/+$/, '')
  if (!key || !base) throw new Error('Eudor is not configured')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 15000)
  try {
    const res = await fetch(base + path, {
      method,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl.signal,
      cache: 'no-store',
    })
    const json = await res.json().catch(() => ({}))
    return { status: res.status, json }
  } finally {
    clearTimeout(timer)
  }
}

export async function sendEudorSms(input: EudorSendInput): Promise<EudorSendResult> {
  const fail = (error: string, transient: boolean): EudorSendResult =>
    ({ ok: false, duplicate: false, transient, httpStatus: 0, error, raw: null })
  if (!eudorConfigured()) return fail('Eudor is not configured', true)
  if (input.refId.length === 0 || input.refId.length > 15) return fail('ref_id must be 1 to 15 characters', false)
  if (input.to.length === 0) return fail('No recipients', false)

  const single = input.category === 'transactional' && input.to.length === 1
  const path = input.category === 'promotional' ? '/v1/sms/promotional' : single ? '/v1/sms/send' : '/v1/sms/bulk'
  const payload: Record<string, unknown> = {
    ref_id: input.refId,
    sender_id: input.senderId,
    message: input.body,
    unicode: input.unicode,
    schedule: input.scheduleIso ?? null,
  }
  if (single) payload.recipient = input.to[0]
  else payload.recipients = input.to

  try {
    const { status, json } = await call('POST', path, payload)
    const base = { httpStatus: status, raw: json }
    if (status >= 200 && status < 300 && json?.status === 'success') {
      return { ...base, ok: true, duplicate: false, transient: false, requestId: json.request_id ? String(json.request_id) : undefined,
        messageCount: json.message_count, recipientCount: json.recipient_count, units: json.units }
    }
    const msg = json?.error_description ?? json?.error ?? json?.status ?? 'Eudor error ' + status
    if (status === 409) return { ...base, ok: false, duplicate: true, transient: false, error: 'Duplicate ref_id: already accepted by Eudor' }
    if (status === 429 || status >= 500) return { ...base, ok: false, duplicate: false, transient: true, error: String(msg) }
    if (status === 401) return { ...base, ok: false, duplicate: false, transient: true, error: 'Eudor rejected the API key or this server IP' }
    return { ...base, ok: false, duplicate: false, transient: false, error: String(msg) }
  } catch (e: any) {
    // Timeout or network error: Eudor may or may not have received it. Retrying with the SAME ref_id is safe (409 on duplicate).
    return fail(e?.name === 'AbortError' ? 'Eudor request timed out' : String(e?.message ?? e), true)
  }
}

export async function getEudorReport(requestId: string) {
  return call('GET', '/v1/sms/report/' + encodeURIComponent(requestId))
}
export async function getEudorStatus(requestId: string, recipient: string) {
  return call('GET', '/v1/sms/status/' + encodeURIComponent(requestId) + '/' + encodeURIComponent(recipient))
}
export async function getEudorBalance() { return call('GET', '/v1/account/balance') }
export async function getEudorRates() { return call('GET', '/v1/account/rate') }

export interface EudorWebhook {
  requestId: string
  recipient: string
  status: 'delivered' | 'failed' | 'sent' | 'expired'
  errorCode: string | null
  timestamp: string | null
}

export function parseEudorWebhook(p: any): EudorWebhook | null {
  const status = String(p?.status ?? '').toLowerCase()
  if (!p?.request_id || !p?.recipient) return null
  if (status !== 'delivered' && status !== 'failed' && status !== 'sent' && status !== 'expired') return null
  return { requestId: String(p.request_id), recipient: String(p.recipient), status, errorCode: p.error_code ? String(p.error_code) : null, timestamp: p.timestamp ? String(p.timestamp) : null }
}

// STOPGAP: Eudor documents no webhook signature. We use a shared secret in the webhook URL until they confirm otherwise.
export function verifyEudorWebhookSecret(provided: string | null): boolean {
  const secret = process.env.EUDOR_WEBHOOK_SECRET
  if (!secret || !provided) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}