// Daily: claims due add-on renewal reminders from the database, emails the school's billing administrators,
// and records each as sent or failed (failed ones are retried by the database after 30 minutes, up to 3 times).
// Auth: Authorization: Bearer <CRON_SECRET>, like the other cron routes.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendEmail } from '@/lib/email/resend'
import { addonReminderEmail } from '@/lib/email/addonReminder'

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse(null, { status: 401 })
  }

  const admin: any = createAdminClient()
  const { data, error } = await admin.rpc('claim_addon_reminders', { p_limit: 50 })
  if (error) {
    console.error('addon-reminders: claim failed', error.message)
    return NextResponse.json({ error: 'claim failed' }, { status: 500 })
  }

  const orgIds = [...new Set(((data ?? []) as any[]).map((r) => r.r_org_id))]
  const langByOrg = new Map<string, string>()
  if (orgIds.length) {
    const { data: orgs } = await admin.from('organizations').select('id, report_language').in('id', orgIds)
    for (const o of (orgs ?? []) as any[]) langByOrg.set(o.id, o.report_language)
  }
  
  const byReminder = new Map<string, any[]>()
  for (const row of (data ?? []) as any[]) {
    const list = byReminder.get(row.r_reminder_id) ?? []
    list.push(row)
    byReminder.set(row.r_reminder_id, list)
  }

  let sent = 0
  let failed = 0

  for (const [reminderId, rows] of byReminder) {
    let delivered = 0
    let lastError = ''
    for (const r of rows) {
      try {
        const { subject, html } = await addonReminderEmail({
          stage: r.r_stage,
          addon: r.r_addon,
          orgName: r.r_org_name,
          recipientName: r.r_name,
          expiresAt: r.r_expires_at,
          graceEndsAt: r.r_grace_ends_at,
          language: langByOrg.get(r.r_org_id) ?? null,
        })
        const res: any = await sendEmail({ to: r.r_email, subject, html })
        if (res && (res.error || res.success === false)) {
          throw new Error(String(res.error?.message ?? res.error ?? 'send failed'))
        }
        delivered++
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err)
        console.error('addon-reminders: send failed', { reminderId, error: lastError })
      }
    }
    const ok = delivered > 0
    await admin.rpc('mark_addon_reminder', { p_id: reminderId, p_ok: ok, p_error: ok ? null : lastError || 'no recipient delivered' })
    if (ok) sent++
    else failed++
  }

  return NextResponse.json({ ok: true, claimed: byReminder.size, sent, failed })
}
