// Daily sweep: sends anything still queued (normally messages are sent the moment they are queued).
// Auth: Authorization: Bearer <CRON_SECRET>, like the other cron routes.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { dispatchQueuedMessages } from '@/lib/messaging/dispatch'

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse(null, { status: 401 })
  }
  const summary = await dispatchQueuedMessages(100)
  return NextResponse.json({ ok: true, ...summary })
}
