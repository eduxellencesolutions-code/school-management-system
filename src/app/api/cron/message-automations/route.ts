// Daily: scans fee dates, sends result/absence/fee notifications that are due, then delivers the queue.
// Auth: Authorization: Bearer <CRON_SECRET>, like the other cron routes.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { runAutomations, sendQueuedUntil } from '@/lib/messaging/automation'

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse(null, { status: 401 })
  }
  const started = Date.now()
  const summary = await runAutomations({ budgetMs: 30000 })
  await sendQueuedUntil(started + 55000)
  return NextResponse.json({ ok: true, ...summary })
}
