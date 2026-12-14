// Daily: checks each active custom domain (DNS, certificate, site response), records the result,
// and emails the platform team when a domain fails, is about to expire, or recovers.
// A failing domain is checked a second time 15 seconds later; two failures in a row raise the alert.
// Auth: Authorization: Bearer <CRON_SECRET>, like the other cron routes.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendEmail } from '@/lib/email/resend'
import { probeDomain, ProbeResult } from '@/lib/domains/probe'

const CONCURRENCY = 5
const RETRY_DELAY_MS = 15_000
const ALERT_EMAIL = process.env.PLATFORM_ALERT_EMAIL || 'j.sylvester@eduxellence.org'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const failing = (p: ProbeResult) => !p.dnsOk || !p.tlsOk || p.httpStatus == null || p.httpStatus >= 400

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse(null, { status: 401 })
  }

  const admin: any = createAdminClient()
  const { data: domains, error } = await admin.rpc('list_domains_to_monitor')
  if (error) {
    console.error('domain-health: list failed', error.message)
    return NextResponse.json({ error: 'list failed' }, { status: 500 })
  }

  const list: any[] = domains ?? []
  const alerts: { host: string; school: string; kind: string; message: string }[] = []
  let checked = 0

  const record = async (d: any, p: ProbeResult) => {
    const { data, error: recErr } = await admin.rpc('record_domain_health', {
      p_domain_id: d.r_domain_id,
      p_dns_ok: p.dnsOk,
      p_dns_detail: p.dnsDetail,
      p_tls_ok: p.tlsOk,
      p_tls_expires: p.tlsExpiresAt,
      p_tls_error: p.tlsError,
      p_http_status: p.httpStatus,
    })
    if (recErr) throw new Error(recErr.message)
    if (data?.alert_kind) {
      alerts.push({ host: d.r_hostname, school: d.r_org_name, kind: data.alert_kind, message: data.message })
    }
  }

  for (let i = 0; i < list.length; i += CONCURRENCY) {
    const batch = list.slice(i, i + CONCURRENCY)

    const first = await Promise.all(
      batch.map(async (d) => {
        try { return await probeDomain(d.r_hostname) } catch { return null }
      }),
    )

    const needsRetry = first.some((p) => p && failing(p))
    if (needsRetry) await sleep(RETRY_DELAY_MS)

    await Promise.all(
      batch.map(async (d, idx) => {
        const p1 = first[idx]
        if (!p1) return
        try {
          await record(d, p1)
          if (failing(p1)) {
            const p2 = await probeDomain(d.r_hostname)
            await record(d, p2)
          }
          checked++
        } catch (err) {
          console.error('domain-health: check failed', { host: d.r_hostname, error: String(err) })
        }
      }),
    )
  }

  if (alerts.length > 0) {
    const rows = alerts
      .map((a) => `<tr><td style="padding:6px;border-bottom:1px solid #e5e7eb">${esc(a.kind.toUpperCase())}</td><td style="padding:6px;border-bottom:1px solid #e5e7eb">${esc(a.host)}</td><td style="padding:6px;border-bottom:1px solid #e5e7eb">${esc(a.school)}</td><td style="padding:6px;border-bottom:1px solid #e5e7eb">${esc(a.message)}</td></tr>`)
      .join('')
    const html = `<div style="font-family:Arial,Helvetica,sans-serif"><p>Custom domain monitoring found ${alerts.length} change${alerts.length === 1 ? '' : 's'}:</p><table style="border-collapse:collapse;font-size:14px"><tr><th align="left">Status</th><th align="left">Domain</th><th align="left">School</th><th align="left">Detail</th></tr>${rows}</table><p><a href="https://admin.eduxellence.org/domain-health">Open domain health</a></p></div>`
    try {
      await sendEmail({ to: ALERT_EMAIL, subject: `Domain monitoring: ${alerts.length} alert${alerts.length === 1 ? '' : 's'}`, html })
    } catch (err) {
      console.error('domain-health: alert email failed', String(err))
    }
  }

  return NextResponse.json({ ok: true, monitored: list.length, checked, alerts: alerts.length })
}
