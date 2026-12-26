'use server'

import { revalidatePath } from 'next/cache'
import { requirePersonal } from '@/lib/personal/ctx'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { analyseSms, MAX_SEGMENTS, OPTOUT_PREVIEW } from '@/lib/messaging/sms'
import { optOutConfigured, optOutLink } from '@/lib/messaging/optout'
import { dispatchQueuedMessages, nigeriaRouteReady } from '@/lib/messaging/dispatch'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'

type Rpc = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

const PURPOSES = ['academic', 'administrative', 'emergency']
const MODES = ['all', 'courses', 'students', 'self']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_BODY = 600

export type SmsInput = { body: string; purpose: string; mode: 'all' | 'courses' | 'students' | 'self'; courseIds: string[]; studentIds: string[]; includeSelf: boolean }

export type QuoteResult = {
  ok: boolean
  error?: string
  code?: string
  recipients?: number
  names?: string[]
  ineligible?: Record<string, number>
  ineligibleList?: { name: string; reason: string }[]
  segments?: number
  totalNgn?: number
  providerNgn?: number
  serviceFeeNgn?: number
  taxNgn?: number
  roundingNgn?: number
  balanceNgn?: number
  sufficient?: boolean
  preview?: string
  routeReady?: boolean
}

function notice(body: string, link: string | null): string {
  return link ? `${body.trimEnd()}\nOpt out: ${link}` : `${body.trimEnd()}\nReply STOP to opt out.`
}

function clean(xs: unknown): string[] {
  return Array.from(new Set((Array.isArray(xs) ? xs : []).map(String).filter((x) => UUID.test(x)))).slice(0, 1000)
}

async function prepare(input: SmsInput) {
  const { user } = await requirePersonal('solo_lecturer')
  const body = String(input.body ?? '').replace(/\r\n/g, '\n').trim()
  if (!body) return { error: 'Write a message first.' as const }
  if (body.length > MAX_BODY) return { error: `Keep the message under ${MAX_BODY} characters.` as const }
  if (!PURPOSES.includes(input.purpose)) return { error: 'Choose what this message is for.' as const }
  if (!MODES.includes(input.mode)) return { error: 'Choose who should receive the message.' as const }
  const rate = await getUsdToNgn()
  if (!rate) return { error: 'The exchange rate is unavailable right now. Please try again shortly.' as const }
  const sample = notice(body, optOutConfigured() ? OPTOUT_PREVIEW : null)
  const sms = analyseSms(sample)
  if (sms.segments > MAX_SEGMENTS) return { error: 'That message is too long. Shorten it.' as const }
  return { userId: user.id as string, body, rate, sms, sample }
}

async function runQuote(userId: string, input: SmsInput, rate: number, segments: number, segmentType: string) {
  const db = hrServiceClient() as unknown as Rpc
  return db.rpc('psms_quote', {
    p_user: userId, p_mode: input.mode, p_course_ids: clean(input.courseIds), p_student_ids: clean(input.studentIds),
    p_include_self: !!input.includeSelf, p_segments: segments, p_segment_type: segmentType, p_usd_to_ngn: rate,
  })
}

function shape(q: any, sample: string, segments: number): QuoteResult {
  const eligible = (q.plan?.eligible ?? []) as { name: string; phone: string }[]
  return {
    ok: true, recipients: Number(q.recipients), names: eligible.slice(0, 30).map((e) => e.name), ineligible: q.plan?.ineligible ?? {}, ineligibleList: q.plan?.ineligible_list ?? [],
    segments, totalNgn: Number(q.total_ngn), providerNgn: Number(q.provider_ngn), serviceFeeNgn: Number(q.service_fee_ngn), taxNgn: Number(q.tax_ngn),
    roundingNgn: Number(q.rounding_ngn), balanceNgn: Number(q.balance_ngn), sufficient: !!q.sufficient, preview: sample,
    routeReady: eligible.every((e) => !e.phone.startsWith('+234')) || nigeriaRouteReady(),
  }
}

export async function quoteSms(input: SmsInput): Promise<QuoteResult> {
  const p = await prepare(input)
  if ('error' in p) return { ok: false, error: p.error }
  const { data, error } = await runQuote(p.userId, input, p.rate, p.sms.segments, p.sms.segmentType)
  if (error || !data) return { ok: false, error: error?.message ?? 'Could not price the message.' }
  if (!data.ok) return { ok: false, error: data.error === 'pricing_unavailable' ? 'Text prices are not available right now.' : 'Could not price the message.' }
  return shape(data, p.sample, p.sms.segments)
}

export type SendResult = QuoteResult & { queued?: number; duplicates?: number; failures?: Record<string, number>; chargedNgn?: number; newBalanceNgn?: number | null }

export async function sendSms(input: SmsInput & { batchId: string; expectedTotal: number }): Promise<SendResult> {
  if (!UUID.test(String(input.batchId))) return { ok: false, error: 'Please refresh the page and try again.' }
  if (!twilioConfigured()) return { ok: false, error: 'Text messaging is not connected yet. Please try again later.' }
  const p = await prepare(input)
  if ('error' in p) return { ok: false, error: p.error }
  const { data, error } = await runQuote(p.userId, input, p.rate, p.sms.segments, p.sms.segmentType)
  if (error || !data || !data.ok) return { ok: false, error: error?.message ?? 'Could not price the message.' }
  const quote = shape(data, p.sample, p.sms.segments)
  if (!quote.recipients) return { ...quote, ok: false, error: 'There is nobody eligible to send to.' }
  if (Math.abs((quote.totalNgn ?? 0) - Number(input.expectedTotal)) > 0.005) {
    return { ...quote, ok: false, code: 'quote_changed', error: 'The price changed since you reviewed it. Please review it again.' }
  }
  if (!quote.sufficient) return { ...quote, ok: false, code: 'insufficient_balance', error: 'Your text wallet does not have enough credit. Top up and try again.' }
  if (!quote.routeReady) return { ...quote, ok: false, code: 'nigeria_route_unavailable', error: 'Texting Nigerian numbers is not switched on yet. Nothing was charged.' }

  const db = hrServiceClient() as unknown as Rpc
  const eligible = (data.plan?.eligible ?? []) as { contact_id: string }[]
  const out: SendResult = { ...quote, ok: true, queued: 0, duplicates: 0, failures: {}, chargedNgn: 0 }
  const bump = (k: string) => { out.failures![k] = (out.failures![k] ?? 0) + 1 }
  for (let i = 0; i < eligible.length; i += 10) {
    await Promise.all(eligible.slice(i, i + 10).map(async (e) => {
      const text = notice(p.body, optOutConfigured() ? optOutLink(e.contact_id) : null)
      const res = await db.rpc('psms_queue_message', {
        p_user: p.userId, p_contact: e.contact_id, p_body: text, p_purpose: input.purpose, p_segment_type: p.sms.segmentType, p_segments: p.sms.segments,
        p_idempotency_key: `${input.batchId}:${e.contact_id}`, p_usd_to_ngn: p.rate, p_batch: input.batchId,
      })
      if (res.error || !res.data) { bump('wallet_error'); return }
      if (res.data.ok) { if (res.data.duplicate) out.duplicates!++; else { out.queued!++; out.chargedNgn! += Number(res.data.charge_ngn ?? 0) } }
      else bump(String(res.data.error ?? 'failed'))
    }))
  }
  try { await dispatchQueuedMessages(25) } catch (e) { console.error('[sms] dispatch failed:', e) }
  const w = await db.rpc('psms_wallet', { p_user: p.userId })
  out.newBalanceNgn = w.data ? Number(w.data.balance) : null
  revalidatePath('/solo-lecturer/sms')
  return out
}

export async function savePhones(text: string): Promise<{ ok: boolean; error?: string; updated?: number; notFound?: number; invalid?: number }> {
  const { user } = await requirePersonal('solo_lecturer')
  const rows = String(text ?? '').split(/\r?\n/).map((l) => l.split(/[,\t;]/).map((x) => x.trim())).filter((p) => p.length >= 2 && p[0] && p[1]).slice(0, 2000).map((p) => ({ matric: p[0], phone: p[1] }))
  if (rows.length === 0) return { ok: false, error: 'Add lines like: matric number, phone number' }
  const db = hrServiceClient() as unknown as Rpc
  const { data, error } = await db.rpc('psms_set_phones', { p_user: user.id, p_rows: rows })
  if (error || !data) return { ok: false, error: error?.message ?? 'Could not save the numbers.' }
  revalidatePath('/solo-lecturer/sms')
  return { ok: true, updated: Number(data.updated), notFound: Number(data.matric_not_found), invalid: Number(data.invalid_phone) }
}