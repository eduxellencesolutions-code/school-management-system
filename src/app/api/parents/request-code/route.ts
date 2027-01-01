import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { dispatchQueuedMessages } from '@/lib/messaging/dispatch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

// POST /api/parents/request-code
// Body: { identifier }  (phone or email the school has on file)
// Public. Always answers the same way so it cannot be used to check whether a number or email is registered.
// The database enforces 3 requests a day per identifier and 20 per IP. The new code is sent by SMS to the phone on
// record and charged to the school's messaging wallet.
const APP_URL = (process.env.NEXT_PUBLIC_RESULTS_URL || 'https://results.eduxellence.org').replace(/\/+$/, '')

function clientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')
  return (forwarded ? forwarded.split(',')[0].trim() : request.headers.get('x-real-ip')) || null
}

export async function POST(request: Request) {
  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: 'invalid_request' }, { status: 400 }) }
  const identifier = String(body?.identifier ?? '').trim().slice(0, 120)
  if (identifier.length < 5) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })

  const admin = createAdminClient()
  const { data: found, error } = await admin.rpc('parent_request_replacement', { p_identifier: identifier, p_ip: clientIp(request) })
  if (error) return NextResponse.json({ error: 'unavailable' }, { status: 500 })
  if (!found?.ok) return NextResponse.json({ error: 'limited' }, { status: 429 })

  const candidates: Array<{ parent_id: string }> = Array.isArray(found.candidates) ? found.candidates.slice(0, 3) : []
  if (candidates.length > 0) {
    const rate = await getUsdToNgn()
    if (!rate) return NextResponse.json({ error: 'unavailable' }, { status: 500 })
    let queued = 0
    for (const c of candidates) {
      const { data } = await admin.rpc('parent_send_replacement', { p_parent: c.parent_id, p_fx: rate, p_link: `${APP_URL}/access` })
      if (data?.ok) queued++
    }
    if (queued > 0) { try { await dispatchQueuedMessages(10) } catch (e) { console.error('[request-code] dispatch failed', e) } }
  }
  return NextResponse.json({ success: true })
}
