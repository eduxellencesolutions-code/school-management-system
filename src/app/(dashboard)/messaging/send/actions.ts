'use server'

import { createHash } from 'node:crypto'
import { requireMessagingAdmin } from '@/lib/messaging/access'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { analyseSms, findUnknownFields, MAX_SEGMENTS, MERGE_FIELDS, mergeVars, renderTemplate, withOptOut } from '@/lib/messaging/sms'
import { optOutConfigured, optOutLink } from '@/lib/messaging/optout'
import { loadRecipients } from '@/lib/messaging/recipients'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'
import { nigeriaRouteReady } from '@/lib/messaging/dispatch'

const PURPOSES = ['academic', 'administrative', 'fee_reminder', 'emergency', 'marketing', 'general']
const MAX_RECIPIENTS = 500
const DAILY_LIMIT = Math.max(1, Number.parseInt(process.env.MESSAGING_DAILY_LIMIT_PER_USER ?? '1000', 10) || 1000)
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
  mode: 'all' | 'selected' | 'groups'
  contactIds: string[]
  groupIds: string[]
}): Promise<QueueResult> {
  const fail = (error: string): QueueResult => ({ ok: false, error, queued: 0, duplicates: 0, failures: {}, chargedNgn: 0, balanceNgn: null })

  const { supabase, orgId, userId } = await requireMessagingAdmin()

  if (!twilioConfigured()) return fail('Messaging is not connected yet. Please try again later.')

  const rawTemplate = String(input.body ?? '').replace(/\r\n/g, '\n').trim()
  if (!rawTemplate) return fail('Write a message first.')
  if (!PURPOSES.includes(input.purpose)) return fail('Choose what this message is for.')
  if (!UUID.test(String(input.batchId))) return fail('Please refresh the page and try again.')

  const template = withOptOut(rawTemplate, input.purpose)
  if (/\{optout_link\}/i.test(template) && !optOutConfigured()) return fail('Opt-out links are not set up yet. Please contact support.')

  const unknown = findUnknownFields(template)
  if (unknown.length) {
    return fail(`Unknown field ${unknown.map((u) => `{${u}}`).join(', ')}. You can use ${MERGE_FIELDS.map((f) => `{${f.token}}`).join(', ')}.`)
  }

  const rate = await getUsdToNgn()
  if (!rate) return fail('The exchange rate is unavailable right now. Please try again shortly.')

  const admin: any = messagingAdminClient()
  const clean = (xs: string[]) => Array.from(new Set((xs ?? []).filter((x) => UUID.test(String(x))))).slice(0, 1000)

  let groupIds: string[] | null = null
  let contactIds: string[] | null = null
  if (input.mode === 'groups') {
    groupIds = clean(input.groupIds)
    if (groupIds.length === 0) return fail('Choose at least one class.')
    await admin.rpc('sync_contacts_from_learners', { p_org: orgId }) // make sure new guardians are saved as contacts
  } else if (input.mode === 'selected') {
    contactIds = clean(input.contactIds)
    if (contactIds.length === 0) return fail('Choose at least one contact.')
  } else if (input.mode !== 'all') {
    return fail('Choose who should receive the message.')
  }

  const loaded = await loadRecipients(orgId, { contactIds, groupIds, limit: MAX_RECIPIENTS + 1 })
  if (loaded.error) return fail('Could not load your contacts.')
  const list = loaded.rows
  if (list.length === 0) return fail('No matching contacts.')
  if (list.length > MAX_RECIPIENTS) return fail(`You can send to up to ${MAX_RECIPIENTS} contacts at a time. Choose fewer classes or contacts.`)

  // Per-user safety limit over the last 24 hours.
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  const { count: sentToday } = await (supabase as any)
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .eq('created_by', userId)
    .gte('created_at', since)
  if ((sentToday ?? 0) + list.length > DAILY_LIMIT) {
    return fail(`Daily sending limit reached (${DAILY_LIMIT} messages per person per day). You have sent ${sentToday ?? 0} in the last 24 hours.`)
  }

  const { data: org } = await (supabase as any).from('organizations').select('name, school_name').eq('id', orgId).maybeSingle()
  const schoolName = String(org?.school_name || org?.name || '').trim()

  const bodyKey = createHash('sha1').update(`${input.purpose}|${template}`).digest('hex').slice(0, 10)
  const ngReady = nigeriaRouteReady()
  const out: QueueResult = { ok: true, queued: 0, duplicates: 0, failures: {}, chargedNgn: 0, balanceNgn: null }
  const bump = (k: string) => { out.failures[k] = (out.failures[k] ?? 0) + 1 }

  for (let i = 0; i < list.length; i += 10) {
    await Promise.all(
      list.slice(i, i + 10).map(async (c) => {
        if (c.phone.startsWith('+234') && !ngReady) { bump('nigeria_route_unavailable'); return }

        const { text, missing } = renderTemplate(template, { ...mergeVars(c, groupIds, schoolName), optout_link: /\{optout_link\}/i.test(template) ? optOutLink(c.id) : '' })
        if (missing.length) { bump('missing_merge_data'); return }
        const sms = analyseSms(text)
        if (sms.segments > MAX_SEGMENTS) { bump('too_long'); return }

        const { data, error: rpcErr } = await admin.rpc('queue_message', {
          p_org: orgId,
          p_user: userId,
          p_channel: 'sms',
          p_contact_id: c.id,
          p_body: text,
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
