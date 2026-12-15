'use server'

import { createHash } from 'node:crypto'
import { requireMessagingAdmin } from '@/lib/messaging/access'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { analyseSms, MAX_SEGMENTS } from '@/lib/messaging/sms'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'
import { nigeriaRouteReady } from '@/lib/messaging/dispatch'

const PURPOSES = ['academic', 'administrative', 'fee_reminder', 'emergency', 'marketing', 'general']
const MAX_RECIPIENTS = 500
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type QueueResult = {
  ok: boolean
  error?: string
  queued: number
  duplicates: number
  failures: Record<string, number>
  chargedNgn: number
  balanceNgn: number | null
}

export async function queueMessages(input: {
  batchId: string
  body: string
  purpose: string
  contactIds: string[]
  allActive: boolean
}): Promise<QueueResult> {
  const fail = (error: string): QueueResult => ({ ok: false, error, queued: 0, duplicates: 0, failures: {}, chargedNgn: 0, balanceNgn: null })

  const { supabase, orgId, userId } = await requireMessagingAdmin()

  if (!twilioConfigured()) return fail('Messaging is not connected yet. Please try again later.')

  const body = String(input.body ?? '').replace(/\r\n/g, '\n').trim()
  if (!body) return fail('Write a message first.')
  if (!PURPOSES.includes(input.purpose)) return fail('Choose what this message is for.')
  if (!UUID.test(String(input.batchId))) return fail('Please refresh the page and try again.')

  const sms = analyseSms(body)
  if (sms.segments > MAX_SEGMENTS) return fail(`That message is too long (${sms.segments} parts). Keep it to ${MAX_SEGMENTS} parts or fewer.`)

  const rate = await getUsdToNgn()
  if (!rate) return fail('The exchange rate is unavailable right now. Please try again shortly.')

  let query = supabase.from('contacts').select('id, phone_e164').eq('organization_id', orgId).eq('is_active', true)
  if (!input.allActive) {
    const ids = Array.from(new Set((input.contactIds ?? []).filter((x) => UUID.test(String(x))))).slice(0, MAX_RECIPIENTS + 1)
    if (ids.length === 0) return fail('Choose at least one contact.')
    query = query.in('id', ids)
  }
  const { data: contacts, error } = await query.limit(MAX_RECIPIENTS + 1)
  if (error) return fail('Could not load your contacts.')

  const list = (contacts ?? []) as { id: string; phone_e164: string }[]
  if (list.length === 0) return fail('No matching contacts.')
  if (list.length > MAX_RECIPIENTS) return fail(`You can send to up to ${MAX_RECIPIENTS} contacts at a time.`)

  const bodyKey = createHash('sha1').update(`${input.purpose}|${body}`).digest('hex').slice(0, 10)
  const ngReady = nigeriaRouteReady()
  const admin: any = messagingAdminClient()

  const out: QueueResult = { ok: true, queued: 0, duplicates: 0, failures: {}, chargedNgn: 0, balanceNgn: null }
  const bump = (k: string) => { out.failures[k] = (out.failures[k] ?? 0) + 1 }

  for (let i = 0; i < list.length; i += 10) {
    await Promise.all(
      list.slice(i, i + 10).map(async (c) => {
        if (c.phone_e164.startsWith('+234') && !ngReady) { bump('nigeria_route_unavailable'); return }
        const { data, error: rpcErr } = await admin.rpc('queue_message', {
          p_org: orgId,
          p_user: userId,
          p_channel: 'sms',
          p_contact_id: c.id,
          p_body: body,
          p_purpose: input.purpose,
          p_segment_type: sms.segmentType,
          p_segments: sms.segments,
          p_idempotency_key: `send:${input.batchId}:${bodyKey}:${c.id}`,
          p_usd_to_ngn: rate,
          p_template_name: null,
        })
        if (rpcErr || !data) { bump('wallet_error'); return }
        if (data.ok) {
          if (data.duplicate) out.duplicates++
          else { out.queued++; out.chargedNgn += Number(data.charge_ngn ?? 0) }
        } else {
          bump(String(data.error ?? 'failed'))
        }
      }),
    )
  }

  const { data: wallet } = await supabase.from('wallets').select('balance').eq('currency', 'NGN').maybeSingle()
  out.balanceNgn = wallet ? Number(wallet.balance) : null
  return out
}
