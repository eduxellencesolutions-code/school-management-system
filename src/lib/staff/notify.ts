import { sendEmail } from '@/lib/email/resend'
import type { OrgAdminCtx } from '@/lib/staff/adminGuard'
import { writeAudit } from '@/lib/staff/adminGuard'
import { analyseSms, MAX_SEGMENTS } from '@/lib/messaging/sms'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { twilioConfigured } from '@/lib/messaging/providers/twilio'
import { dispatchQueuedMessages, nigeriaRouteReady } from '@/lib/messaging/dispatch'

export type DeliveryResult = { name: string; channel: 'email' | 'sms'; ok: boolean; note: string }
export type InviteToSend = {
  id: string; name: string; staffNumber: string; email: string | null; phone?: string | null; code: string; expiresAt: string
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c])
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

function buildHtml(org: string, i: InviteToSend, link: string) {
  const expires = new Date(i.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111">
<h2 style="margin:0 0 8px">${esc(org)}</h2>
<p>Hello ${esc(i.name)},</p>
<p>You have been invited to activate your staff account.</p>
<p style="margin:16px 0 4px">Your Staff ID: <b>${esc(i.staffNumber)}</b></p>
<p style="margin:0 0 4px">Your invitation code:</p>
<p style="font-family:monospace;font-size:26px;letter-spacing:3px;background:#f3f4f6;padding:12px;text-align:center;margin:0 0 16px"><b>${esc(i.code)}</b></p>
<p><a href="${esc(link)}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Activate my account</a></p>
<p style="font-size:13px;color:#555">Or open ${esc(link)}, enter the code and your Staff ID, then choose your own password.</p>
<p style="font-size:13px;color:#555">The code works once and is valid until ${esc(expires)}. Do not share it. If you were not expecting this, ignore this email.</p>
</div>`
}

export async function emailInvitations(
  ctx: OrgAdminCtx, req: Request, items: InviteToSend[], origin: string,
): Promise<DeliveryResult[]> {
  const { data: org } = await ctx.admin.from('organizations').select('name').eq('id', ctx.orgId).maybeSingle()
  const orgName = String(org?.name ?? 'Your school').replace(/[\r\n]/g, ' ')
  const link = `${origin}/staff/activate`
  const results: DeliveryResult[] = []
  const sentIds: string[] = []

  const sendOne = async (i: InviteToSend) => {
    if (!i.email) {
      results.push({ name: i.name, channel: 'email', ok: false, note: 'No email address. Use the printed slip.' })
      return
    }
    try {
      const r = (await sendEmail({
        to: i.email,
        subject: `Your staff account invitation for ${orgName}`.slice(0, 150),
        html: buildHtml(orgName, i, link),
        fromName: orgName,
      })) as unknown
      const failed = r === false || (typeof r === 'object' && r !== null && 'error' in r && !!(r as { error?: unknown }).error)
      if (failed) {
        results.push({ name: i.name, channel: 'email', ok: false, note: 'The email service refused it. Try New code and send again.' })
      } else {
        results.push({ name: i.name, channel: 'email', ok: true, note: 'Sent' })
        sentIds.push(i.id)
      }
    } catch (e) {
      console.error('[staff-invite-email]', e)
      const why = e instanceof Error ? e.message.replace(/\s+/g, ' ').slice(0, 160) : 'unknown error'
      results.push({ name: i.name, channel: 'email', ok: false, note: `Sending failed: ${why}` })
    }
  }

  for (let n = 0; n < items.length; n += 3) {
    await Promise.all(items.slice(n, n + 3).map(sendOne))
    if (n + 3 < items.length) await sleep(1000)
  }

  if (sentIds.length) {
    await ctx.admin.from('staff_invitations')
      .update({ send_count: 1, last_sent_at: new Date().toISOString() })
      .in('id', sentIds).eq('organization_id', ctx.orgId)
  }
  await writeAudit(ctx, req, 'staff_invitations_emailed', null, {
    attempted: items.length, sent: sentIds.length, invitation_ids: sentIds,
  })
  return results
}

function toE164(p: string): string | null {
  const d = p.replace(/[\s()-]/g, '')
  if (/^\+\d{8,15}$/.test(d)) return d
  if (/^234\d{10}$/.test(d)) return '+' + d
  if (/^0\d{10}$/.test(d)) return '+234' + d.slice(1)
  return null
}

export async function smsInvitations(
  ctx: OrgAdminCtx, req: Request, items: InviteToSend[], origin: string,
): Promise<DeliveryResult[]> {
  const results: DeliveryResult[] = []
  const note = (i: InviteToSend, ok: boolean, text: string) =>
    results.push({ name: i.name, channel: 'sms', ok, note: text })

  if (!twilioConfigured()) { items.forEach(i => note(i, false, 'SMS is not set up yet.')); return results }
  const rate = await getUsdToNgn()
  if (!rate) { items.forEach(i => note(i, false, 'Exchange rate unavailable. Try again shortly.')); return results }

  const { data: org } = await ctx.admin.from('organizations').select('name, school_name').eq('id', ctx.orgId).maybeSingle()
  const orgName = String(org?.school_name || org?.name || 'Your school').replace(/[\r\n]/g, ' ').slice(0, 60)
  const linked: string[] = []

  for (const i of items) {
    try {
      if (!i.phone) { note(i, false, 'No phone number. Use the printed slip or email.'); continue }
      const phone = toE164(i.phone)
      if (!phone) { note(i, false, 'Phone number must include the country code, for example +234.'); continue }
      if (phone.startsWith('+234') && !nigeriaRouteReady()) {
        note(i, false, 'SMS to Nigerian numbers is not available yet. Use email or the printed slip.'); continue
      }

      let contactId: string | null = null
      const { data: existing } = await ctx.admin.from('contacts').select('id, is_active')
        .eq('organization_id', ctx.orgId).eq('phone_e164', phone).maybeSingle()
      if (existing) {
        if (!existing.is_active) { note(i, false, 'This number is saved as an inactive contact.'); continue }
        contactId = existing.id as string
      } else {
        const parts = i.name.trim().split(/\s+/)
        const { data: ins, error: insErr } = await ctx.admin.from('contacts').insert({
          organization_id: ctx.orgId, contact_type: 'staff', first_name: parts[0],
          last_name: parts.slice(1).join(' ') || null, display_name: i.name, phone_e164: phone,
          email: i.email, source: 'manual_entry', created_by: ctx.userId,
        }).select('id').single()
        if (insErr || !ins) { note(i, false, 'Could not save the phone number as a contact.'); continue }
        contactId = ins.id as string
      }

      const first = i.name.trim().split(/\s+/)[0]
      const until = new Date(i.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      const text = `${orgName}: Hi ${first}, activate your staff account at ${origin}/staff/activate Staff ID: ${i.staffNumber} Code: ${i.code} Valid until ${until}.`
      const sms = analyseSms(text)
      if (sms.segments > MAX_SEGMENTS) { note(i, false, 'The message is too long.'); continue }

      const { data, error } = await ctx.admin.rpc('queue_message', {
        p_org: ctx.orgId, p_user: ctx.userId, p_channel: 'sms', p_contact_id: contactId, p_body: text,
        p_purpose: 'administrative', p_segment_type: sms.segmentType, p_segments: sms.segments,
        p_idempotency_key: `staffinvite:${i.id}`, p_usd_to_ngn: rate, p_template_name: null,
      })
      if (error || !data) { note(i, false, 'Could not queue the SMS.'); continue }
      if (!data.ok) {
        const msg: Record<string, string> = {
          insufficient_balance: 'Not enough balance in the communication wallet.',
          suppressed: 'This number has opted out of SMS.',
          consent_withdrawn: 'This person declined messages.',
          pricing_unavailable: 'No SMS price is set for this country.',
        }
        note(i, false, msg[String(data.error)] ?? 'Could not queue the SMS.'); continue
      }
      linked.push(i.id)
      await ctx.admin.from('staff_invitations')
        .update({ sms_message_id: data.message_id, send_count: 1, last_sent_at: new Date().toISOString() })
        .eq('id', i.id).eq('organization_id', ctx.orgId)
      note(i, true, `Queued (N${Number(data.charge_ngn ?? 0)} charged to your wallet)`)
    } catch {
      note(i, false, 'Sending failed. Try New code and send again.')
    }
  }

  if (linked.length) { try { await dispatchQueuedMessages(25) } catch { /* the daily sweep will retry */ } }
  await writeAudit(ctx, req, 'staff_invitations_sms_queued', null, { attempted: items.length, queued: linked.length, invitation_ids: linked })
  return results
}
