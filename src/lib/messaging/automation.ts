// Automatic messages. Server-only. Reads events captured by database triggers, queues messages through the same wallet,
// consent and opt-out rules as manual sends, then lets the normal sender deliver them.
import { messagingAdminClient } from '@/lib/messaging/admin'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { analyseSms, MAX_SEGMENTS, mergeVars, renderTemplate } from '@/lib/messaging/sms'
import { loadRecipients } from '@/lib/messaging/recipients'
import type { RecipientRow } from '@/lib/messaging/recipients'
import { TEMPLATE_FIELDS, templateFor } from '@/lib/messaging/automation-templates'
import type { TemplateKey } from '@/lib/messaging/automation-templates'
import { dispatchQueuedMessages, nigeriaRouteReady } from '@/lib/messaging/dispatch'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'

const APP_URL = (process.env.APP_BASE_URL || 'https://results.eduxellence.org').replace(/\/$/, '')
const DEFER_CODES = new Set(['insufficient_balance', 'nigeria_route_unavailable', 'wallet_error'])
const STAFF_ROLES = ['principal', 'proprietor', 'admin', 'school_admin']
const MAX_ATTEMPTS = 5

export interface AutomationSummary {
  ran: boolean
  reason?: string
  claimed: number
  done: number
  skipped: number
  deferred: number
  failed: number
  queued: number
  staffSummaries: number
}

interface Outcome {
  status: 'done' | 'skipped'
  queued: number
  notes: Record<string, number>
  defer: boolean
  reason?: string
}

const fmtDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const todayLagos = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date())
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000)
const money = (currency: string, n: number) => `${currency} ${Math.round(n).toLocaleString('en-NG')}`

const STAGE_WINDOW: Record<string, [number, number, TemplateKey]> = {
  before_7: [-7, -5, 'fee_before'],
  due: [0, 2, 'fee_due'],
  overdue_7: [7, 9, 'fee_overdue'],
}

async function each<T>(items: T[], fn: (x: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += 10) await Promise.all(items.slice(i, i + 10).map(fn))
}

function narrow(rows: RecipientRow[], learnerId: string): RecipientRow[] {
  return rows
    .filter((r) => r.learners.some((l) => l.id === learnerId))
    .map((r) => ({ ...r, learners: r.learners.filter((l) => l.id === learnerId) }))
}

export async function runAutomations(opts: { orgId?: string; budgetMs?: number } = {}): Promise<AutomationSummary> {
  const out: AutomationSummary = { ran: false, claimed: 0, done: 0, skipped: 0, deferred: 0, failed: 0, queued: 0, staffSummaries: 0 }
  if (!twilioConfigured()) return { ...out, reason: 'Messaging is not connected yet.' }
  const rate = await getUsdToNgn()
  if (!rate) return { ...out, reason: 'The exchange rate is unavailable.' }

  const admin: any = messagingAdminClient()
  const started = Date.now()
  const budget = opts.budgetMs ?? 40000
  const today = todayLagos()

  await admin.rpc('enqueue_fee_reminder_events')
  const { data: claimed, error: claimErr } = await admin.rpc('claim_automation_events', { p_limit: 200, p_org: opts.orgId ?? null })
  if (claimErr) return { ...out, reason: 'Could not read the automatic message queue.' }
  const events = (claimed ?? []) as any[]
  out.ran = true
  out.claimed = events.length

  const settingsCache = new Map<string, any>()
  const orgCache = new Map<string, { schoolName: string; currency: string }>()
  const groupCache = new Map<string, RecipientRow[]>()
  const synced = new Set<string>()
  const staffDates = new Set<string>()
  const paused = new Set<string>()
  const queuedByOrg = new Map<string, number>()

  const getSettings = async (org: string) => {
    if (!settingsCache.has(org)) {
      const { data } = await admin.from('message_automation_settings').select('*').eq('organization_id', org).maybeSingle()
      settingsCache.set(org, data ?? null)
    }
    return settingsCache.get(org)
  }
  const getOrg = async (org: string) => {
    if (!orgCache.has(org)) {
      const { data } = await admin.from('organizations').select('name, school_name, billing_currency').eq('id', org).maybeSingle()
      orgCache.set(org, { schoolName: String(data?.school_name || data?.name || '').trim(), currency: String(data?.billing_currency || 'NGN') })
    }
    return orgCache.get(org)!
  }
  const rowsForGroup = async (org: string, groupId: string) => {
    const key = `${org}:${groupId}`
    if (!groupCache.has(key)) {
      if (!synced.has(org)) { await admin.rpc('sync_contacts_from_learners', { p_org: org }); synced.add(org) }
      const loaded = await loadRecipients(org, { groupIds: [groupId], limit: 5000 })
      groupCache.set(key, loaded.rows)
    }
    return groupCache.get(key)!
  }
  const groupOf = async (learnerId: string): Promise<string | null> => {
    const { data } = await admin.from('learners').select('group_id').eq('id', learnerId).maybeSingle()
    return data?.group_id ?? null
  }

  const queueOne = async (org: string, c: { id: string; phone: string }, text: string, purpose: string, key: string, o: Outcome) => {
    let code: string
    if (c.phone.startsWith('+234') && !nigeriaRouteReady()) {
      code = 'nigeria_route_unavailable'
    } else if (analyseSms(text).segments > MAX_SEGMENTS) {
      code = 'too_long'
    } else {
      const sms = analyseSms(text)
      const { data, error } = await admin.rpc('queue_message', {
        p_org: org, p_user: null, p_channel: 'sms', p_contact_id: c.id, p_body: text, p_purpose: purpose,
        p_segment_type: sms.segmentType, p_segments: sms.segments, p_idempotency_key: key, p_usd_to_ngn: rate, p_template_name: null,
      })
      code = error || !data ? 'wallet_error' : data.ok ? (data.duplicate ? 'duplicate' : 'queued') : String(data.error ?? 'failed')
    }
    if (code === 'queued') {
      o.queued++; out.queued++
      queuedByOrg.set(org, (queuedByOrg.get(org) ?? 0) + 1)
    } else if (code !== 'duplicate') {
      o.notes[code] = (o.notes[code] ?? 0) + 1
      if (DEFER_CODES.has(code)) o.defer = true
      if (code === 'insufficient_balance') paused.add(org)
    }
  }
  const note = (o: Outcome, k: string) => { o.notes[k] = (o.notes[k] ?? 0) + 1 }
  const skip = (o: Outcome, reason: string) => { o.status = 'skipped'; o.reason = reason }

  const handleResult = async (ev: any, o: Outcome) => {
    const org = ev.organization_id as string
    const s = await getSettings(org)
    if (!s?.results_enabled) return skip(o, 'switched off')
    const p = ev.payload ?? {}
    const { data: rep } = await admin.from('reports').select('id, report_status').eq('id', p.report_id).maybeSingle()
    if (!rep || rep.report_status !== 'published') return skip(o, 'no longer published')
    const { data: term } = await admin.from('terms').select('name').eq('id', p.term_id).maybeSingle()
    const learnerId = (p.learner_id as string | null) ?? null
    const groupId = (p.group_id as string | null) ?? (learnerId ? await groupOf(learnerId) : null)
    if (!groupId) return skip(o, 'no class found')
    let rows = await rowsForGroup(org, groupId)
    if (learnerId) rows = narrow(rows, learnerId)
    const { schoolName } = await getOrg(org)
    const tpl = templateFor(s.templates, 'result')
    await each(rows, async (r) => {
      const vars = { ...mergeVars(r, [groupId], schoolName), term: term?.name || 'this term', link: `${APP_URL}/parent/results` }
      const { text, missing } = renderTemplate(tpl, vars, TEMPLATE_FIELDS.result)
      if (missing.length) return note(o, 'missing_merge_data')
      await queueOne(org, r, text, 'academic', `auto:result:${ev.id}:${r.id}`, o)
    })
  }

  const handleInvoice = async (ev: any, o: Outcome) => {
    const org = ev.organization_id as string
    const s = await getSettings(org)
    if (!s?.invoice_enabled) return skip(o, 'switched off')
    const p = ev.payload ?? {}
    const { data: inv } = await admin.from('invoices').select('id, status, student_fee_account_id').eq('id', p.invoice_id).maybeSingle()
    if (!inv || inv.status !== 'issued') return skip(o, 'invoice no longer issued')
    const { data: items } = await admin.from('invoice_line_items').select('amount, due_date').eq('invoice_id', inv.id)
    const total = ((items ?? []) as any[]).reduce((n, i) => n + Number(i.amount ?? 0), 0)
    if (!(total > 0)) return skip(o, 'no amount on invoice')
    const dues = ((items ?? []) as any[]).map((i) => i.due_date).filter(Boolean).map((d) => String(d).slice(0, 10)).sort()
    const { data: acct } = await admin.from('student_fee_accounts').select('learner_id, currency').eq('id', inv.student_fee_account_id).maybeSingle()
    if (!acct) return skip(o, 'fee account not found')
    const { data: learner } = await admin.from('learners').select('id, group_id, is_active').eq('id', acct.learner_id).maybeSingle()
    if (!learner?.is_active || !learner.group_id) return skip(o, 'learner not active')
    const { schoolName, currency } = await getOrg(org)
    const rows = narrow(await rowsForGroup(org, learner.group_id), learner.id)
    const tpl = templateFor(s.templates, 'invoice_issued')
    await each(rows, async (r) => {
      const vars = { ...mergeVars(r, [learner.group_id], schoolName), amount: money(String(acct.currency || currency), total), due_date: dues[0] ? fmtDate(dues[0]) : 'the due date' }
      const { text, missing } = renderTemplate(tpl, vars, TEMPLATE_FIELDS.invoice_issued)
      if (missing.length) return note(o, 'missing_merge_data')
      await queueOne(org, r, text, 'fee_reminder', `auto:invoice:${ev.id}:${r.id}`, o)
    })
  }

  const handleHomework = async (ev: any, o: Outcome) => {
    const org = ev.organization_id as string
    const s = await getSettings(org)
    if (!s?.homework_enabled) return skip(o, 'switched off')
    const p = ev.payload ?? {}
    const { data: hw } = await admin.from('homework_assignments').select('id, title, due_date, group_id, subject_id').eq('id', p.assignment_id).maybeSingle()
    if (!hw) return skip(o, 'homework no longer exists')
    if (daysBetween(today, String(hw.due_date)) > 0) return skip(o, 'already past due')
    const { data: subj } = await admin.from('subjects').select('name').eq('id', hw.subject_id).maybeSingle()
    const subjectName = String(subj?.name ?? '').trim() || 'new'
    const title = String(hw.title ?? '').trim().slice(0, 60)
    const rows = await rowsForGroup(org, hw.group_id)
    const { schoolName } = await getOrg(org)
    const tpl = templateFor(s.templates, 'homework')
    await each(rows, async (r) => {
      const vars = { ...mergeVars(r, [hw.group_id], schoolName), subject: subjectName, title, due_date: fmtDate(String(hw.due_date)) }
      const { text, missing } = renderTemplate(tpl, vars, TEMPLATE_FIELDS.homework)
      if (missing.length) return note(o, 'missing_merge_data')
      await queueOne(org, r, text, 'academic', `auto:homework:${ev.id}:${r.id}`, o)
    })
  }

  const handleAbsence = async (ev: any, o: Outcome) => {
    const org = ev.organization_id as string
    const p = ev.payload ?? {}
    if (p.date) staffDates.add(`${org}|${p.date}`)
    const s = await getSettings(org)
    if (!s?.absence_parent_enabled) return skip(o, 'parent alerts switched off')
    const { data: rec } = await admin.from('attendance_records').select('id, status, learner_id, group_id, date').eq('id', p.record_id).maybeSingle()
    if (!rec || String(rec.status ?? '').trim().toLowerCase() !== 'absent') return skip(o, 'no longer marked absent')
    if (daysBetween(today, String(rec.date)) > 3) return skip(o, 'too old')
    const groupId = (rec.group_id as string | null) ?? (await groupOf(rec.learner_id))
    if (!groupId) return skip(o, 'no class found')
    const rows = narrow(await rowsForGroup(org, groupId), rec.learner_id)
    const { schoolName } = await getOrg(org)
    const tpl = templateFor(s.templates, 'absence_parent')
    await each(rows, async (r) => {
      const { text, missing } = renderTemplate(tpl, { ...mergeVars(r, [groupId], schoolName), date: fmtDate(String(rec.date)) }, TEMPLATE_FIELDS.absence_parent)
      if (missing.length) return note(o, 'missing_merge_data')
      await queueOne(org, r, text, 'administrative', `auto:absence:${ev.id}:${r.id}`, o)
    })
  }

  const handleFee = async (ev: any, o: Outcome) => {
    const org = ev.organization_id as string
    const s = await getSettings(org)
    if (!s?.fee_enabled) return skip(o, 'switched off')
    const p = ev.payload ?? {}
    const win = STAGE_WINDOW[String(p.stage)]
    if (!win) return skip(o, 'unknown stage')
    const { data: fr } = await admin.from('fee_records').select('id, learner_id, term_id, total_expected, total_paid, due_date').eq('id', p.fee_record_id).maybeSingle()
    if (!fr || !fr.due_date) return skip(o, 'fee record not found')
    const outstanding = Number(fr.total_expected ?? 0) - Number(fr.total_paid ?? 0)
    if (!(outstanding > 0)) return skip(o, 'already paid')
    const off = daysBetween(today, String(fr.due_date))
    if (off < win[0] || off > win[1]) return skip(o, 'outside the reminder window')
    const { data: learner } = await admin.from('learners').select('id, group_id, is_active').eq('id', fr.learner_id).maybeSingle()
    if (!learner?.is_active || !learner.group_id) return skip(o, 'learner not active')
    const { data: acct } = await admin.from('student_fee_accounts').select('currency').eq('learner_id', fr.learner_id).eq('term_id', fr.term_id).maybeSingle()
    const { schoolName, currency } = await getOrg(org)
    const rows = narrow(await rowsForGroup(org, learner.group_id), fr.learner_id)
    const tpl = templateFor(s.templates, win[2])
    await each(rows, async (r) => {
      const vars = { ...mergeVars(r, [learner.group_id], schoolName), amount: money(String(acct?.currency || currency), outstanding), due_date: fmtDate(String(fr.due_date)) }
      const { text, missing } = renderTemplate(tpl, vars, TEMPLATE_FIELDS[win[2]])
      if (missing.length) return note(o, 'missing_merge_data')
      await queueOne(org, r, text, 'fee_reminder', `auto:fee:${ev.id}:${r.id}`, o)
    })
  }

  for (let i = 0; i < events.length; i++) {
    if (Date.now() - started > budget) {
      await admin.from('message_automation_events').update({ status: 'pending' }).in('id', events.slice(i).map((e) => e.id))
      break
    }
    const ev = events[i]
    const o: Outcome = { status: 'done', queued: 0, notes: {}, defer: false }
    try {
      if (ev.trigger_type === 'result_published') await handleResult(ev, o)
      else if (ev.trigger_type === 'absence') await handleAbsence(ev, o)
      else if (ev.trigger_type === 'fee_reminder') await handleFee(ev, o)
      else if (ev.trigger_type === 'homework') await handleHomework(ev, o)
      else if (ev.trigger_type === 'invoice') await handleInvoice(ev, o)
      else skip(o, 'unknown event')
    } catch (e) {
      console.error('[automation] event failed', ev.id, e)
      o.defer = true
      o.notes.error = 1
    }

    const text = [o.reason, ...Object.entries(o.notes).map(([k, n]) => `${k}: ${n}`)].filter(Boolean).join('; ').slice(0, 500)
    if (o.defer) {
      const attempts = Number(ev.attempts ?? 0) + 1
      if (attempts >= MAX_ATTEMPTS) {
        await admin.from('message_automation_events').update({ status: 'failed', attempts, queued_count: o.queued, note: text, processed_at: new Date().toISOString() }).eq('id', ev.id)
        out.failed++
      } else {
        await admin.from('message_automation_events').update({
          status: 'pending', attempts, queued_count: o.queued, note: text, run_after: new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
        }).eq('id', ev.id)
        out.deferred++
      }
    } else {
      await admin.from('message_automation_events').update({
        status: o.status, queued_count: o.queued, note: text, processed_at: new Date().toISOString(),
      }).eq('id', ev.id)
      if (o.status === 'done') out.done++; else out.skipped++
    }
  }

  // One summary per school per day for the principal and proprietor.
  for (const key of Array.from(staffDates)) {
    if (Date.now() - started > budget + 10000) break
    const [org, date] = key.split('|')
    try { out.staffSummaries += await sendStaffSummary(org, date) } catch (e) { console.error('[automation] staff summary failed', e) }
  }

  const stamp = new Date().toISOString()
  for (const org of Array.from(paused)) {
    await admin.from('message_automation_settings').update({ paused_reason: 'Your messaging wallet is too low, so automatic messages are waiting. Top up to continue.', paused_at: stamp }).eq('organization_id', org)
  }
  for (const org of Array.from(queuedByOrg.keys())) {
    if (!paused.has(org)) await admin.from('message_automation_settings').update({ paused_reason: null, paused_at: null }).eq('organization_id', org).not('paused_reason', 'is', null)
  }
  return out

  async function sendStaffSummary(org: string, date: string): Promise<number> {
    const s = await getSettings(org)
    if (!s?.absence_staff_enabled) return 0
    if (daysBetween(today, date) > 3) return 0

    const { data: recs } = await admin.from('attendance_records').select('group_id').eq('organization_id', org).eq('date', date).ilike('status', 'absent').limit(5000)
    const list = (recs ?? []) as { group_id: string | null }[]
    if (list.length === 0) return 0

    const counts = new Map<string, number>()
    for (const r of list) if (r.group_id) counts.set(r.group_id, (counts.get(r.group_id) ?? 0) + 1)
    const ids = Array.from(counts.keys())
    const names = new Map<string, string>()
    if (ids.length) {
      const { data: gs } = await admin.from('groups').select('id, name').in('id', ids)
      for (const g of gs ?? []) names.set(g.id, g.name)
    }
    const sorted = ids.map((id) => ({ name: names.get(id) ?? 'Class', n: counts.get(id) ?? 0 })).sort((a, b) => b.n - a.n)
    const top = sorted.slice(0, 3).map((x) => `${x.name} (${x.n})`).join(', ')
    const breakdown = sorted.length > 3 ? `${top} and ${sorted.length - 3} more classes.` : sorted.length ? `${top}.` : ''

    const roles = ((s.absence_staff_roles ?? []) as string[]).filter((r) => STAFF_ROLES.includes(r))
    if (roles.length === 0) return 0
    const { data: users } = await admin.from('users').select('id, name, phone').eq('organization_id', org).in('role', roles).eq('is_active', true)
    const phones: { phone: string; name: string }[] = []
    for (const u of users ?? []) {
      if (!u.phone) continue
      const { data: norm } = await admin.rpc('normalize_phone_e164', { p_raw: u.phone })
      if (norm) phones.push({ phone: norm as string, name: String(u.name || 'Staff') })
    }
    if (phones.length === 0) return 0

    await admin.from('contacts').upsert(
      phones.map((p) => ({
        organization_id: org, contact_type: 'staff', first_name: p.name, display_name: p.name, phone_e164: p.phone, source: 'staff_user', tags: [], is_active: true,
      })),
      { onConflict: 'organization_id,phone_e164', ignoreDuplicates: true },
    )
    const { data: contacts } = await admin.from('contacts').select('id, phone_e164').eq('organization_id', org).eq('is_active', true).in('phone_e164', phones.map((p) => p.phone))

    const { schoolName } = await getOrg(org)
    const tpl = templateFor(s.templates, 'absence_staff')
    const { text, missing } = renderTemplate(
      tpl,
      { school_name: schoolName, count: String(list.length), date: fmtDate(date), breakdown },
      TEMPLATE_FIELDS.absence_staff,
    )
    if (missing.length) return 0
    const o: Outcome = { status: 'done', queued: 0, notes: {}, defer: false }
    for (const c of contacts ?? []) {
      await queueOne(org, { id: c.id, phone: c.phone_e164 }, text, 'administrative', `auto:absence_staff:${org}:${date}:${c.id}`, o)
    }
    return o.queued
  }
}

// Sends what is queued, within the time left.
export async function sendQueuedUntil(deadlineMs: number): Promise<void> {
  while (Date.now() < deadlineMs) {
    const s = await dispatchQueuedMessages(20)
    if (!s.claimed) break
  }
}
