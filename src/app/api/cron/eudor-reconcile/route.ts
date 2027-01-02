// Reconciles Eudor messages whose delivery report never arrived by the webhook.
// Auth: Authorization: Bearer <CRON_SECRET>, like the other cron routes. Run every 10 to 15 minutes.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient } from '@/lib/auth/requestUser'
import { getEudorReport, parseEudorWebhook } from '@/lib/messaging/providers/eudor'
import { eudorEnabled } from '@/lib/messaging/dispatch-eudor'
import { applyEudorStatus } from '@/lib/messaging/eudor-apply'

const MAX_REQUESTS_PER_RUN = 40
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) return new NextResponse(null, { status: 401 })
  if (!eudorEnabled()) return NextResponse.json({ ok: true, skipped: true })

  const admin: any = getServiceClient()
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString()
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  const { data, error } = await admin.from('messages').select('provider_reference')
    .eq('provider', 'eudor').in('status', ['submitted', 'sent']).not('provider_reference', 'is', null)
    .lt('created_at', tenMinutesAgo).gt('created_at', sevenDaysAgo).order('created_at', { ascending: true }).limit(300)
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })

  const refs = Array.from(new Set(((data ?? []) as any[]).map((r) => String(r.provider_reference)))).slice(0, MAX_REQUESTS_PER_RUN)
  const out = { requests: refs.length, applied: 0, notFound: 0, errors: 0, rateLimited: false }

  for (const ref of refs) {
    let res: { status: number; json: any }
    try { res = await getEudorReport(ref) } catch { out.errors++; continue }
    if (res.status === 429) { out.rateLimited = true; break }
    if (res.status < 200 || res.status >= 300) { out.errors++; continue }
    const statuses = Array.isArray(res.json?.statuses) ? res.json.statuses : []
    for (const s of statuses) {
      const hook = parseEudorWebhook({ ...s, request_id: ref })
      if (!hook) continue
      const r = await applyEudorStatus(admin, hook)
      if (r === 'applied') out.applied++
      else if (r === 'not_found') out.notFound++
      else out.errors++
    }
    await sleep(200)
  }
  return NextResponse.json({ ok: true, ...out })
}