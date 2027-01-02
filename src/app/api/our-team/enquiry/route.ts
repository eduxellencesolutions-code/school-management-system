import { rateLimit } from '@/lib/security/rateLimit'
export const runtime = 'nodejs'
import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { getPortalContext } from '@/lib/domains/portalContext'
import { hrServiceClient } from '@/lib/hr/serviceClient'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: NextRequest) {
  const __rl = await rateLimit(req, 'our-team-enquiry', 5, 3600)
  if (!__rl.ok) return __rl.response
  const body = await req.json().catch(() => ({}))
  if (body?.website) return NextResponse.json({ ok: true })
  const portal = await getPortalContext()
  const orgId = portal.organizationId
  if (!orgId) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
  const ipHash = createHash('sha256').update(`${ip}|${process.env.OPTOUT_SECRET ?? process.env.CRON_SECRET ?? 'enquiry'}`).digest('hex').slice(0, 32)
  const db = hrServiceClient() as any
  const { data, error } = await db.rpc('school_staff_submit_enquiry', {
    p_org: orgId, p_profile: typeof body.profileId === 'string' && UUID.test(body.profileId) ? body.profileId : null,
    p_name: String(body.name ?? ''), p_email: String(body.email ?? ''), p_phone: String(body.phone ?? ''), p_message: String(body.message ?? ''), p_ip_hash: ipHash,
  })
  if (error || !data) return NextResponse.json({ error: 'Your message could not be sent. Please try again.' }, { status: 500 })
  if (!data.ok) {
    if (data.error === 'too_many') return NextResponse.json({ error: 'Too many messages from your connection. Please try again later.' }, { status: 429 })
    if (data.error === 'invalid') return NextResponse.json({ error: data.message }, { status: 400 })
    return NextResponse.json({ error: 'This page is not available.' }, { status: 404 })
  }

  // The message is already saved in the school's inbox. Email is a convenience on top.
  try {
    const to = (data.recipients ?? []) as string[]
    if (process.env.RESEND_API_KEY && to.length) {
      const resend = new Resend(process.env.RESEND_API_KEY)
      const school = String(data.org_name ?? 'School').replace(/[<>"]/g, '')
      const about = data.profile_name ? `<p><strong>About:</strong> ${esc(String(data.profile_name))}</p>` : ''
      const html = `<p>A message was sent through your school website's team page.</p>${about}<p><strong>From:</strong> ${esc(String(body.name ?? ''))}</p>` +
        `<p><strong>Email:</strong> ${esc(String(body.email ?? '')) || '-'}<br><strong>Phone:</strong> ${esc(String(body.phone ?? '')) || '-'}</p>` +
        `<p style="white-space:pre-wrap">${esc(String(body.message ?? ''))}</p><p>You can also see it under Staff directory, then Enquiries.</p>`
      const sent = await resend.emails.send({
        from: `${school} <notifications@eduxellence.org>`, to, subject: 'New message from your school website',
        replyTo: typeof body.email === 'string' && body.email.includes('@') ? body.email : undefined, html,
      })
      if (!sent.error) await db.rpc('school_staff_enquiry_mark_emailed', { p_id: data.id })
    }
  } catch (e) {
    console.error('[our-team] enquiry email failed:', e)
  }
  return NextResponse.json({ ok: true })
}