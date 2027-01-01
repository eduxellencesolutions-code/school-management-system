import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// POST /api/parents/access
// Body: { identifier, code }  (identifier = the phone number or email the school has on file)
// Public: this is the parent sign-in. The database checks the hashed code, expiry and rate limits; this route only
// turns a verified parent into a session link. Errors are deliberately generic.
const APP_URL = (process.env.NEXT_PUBLIC_RESULTS_URL || 'https://results.eduxellence.org').replace(/\/+$/, '')

function clientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')
  return (forwarded ? forwarded.split(',')[0].trim() : request.headers.get('x-real-ip')) || null
}

export async function POST(request: Request) {
  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: 'invalid_request' }, { status: 400 }) }

  const identifier = String(body?.identifier ?? '').trim().slice(0, 120)
  const code = String(body?.code ?? '').trim().toUpperCase().slice(0, 16)
  if (!identifier && code) {
    // A client that still sends only a code (for example an older mobile app). Logged so it can be found before it is switched off.
    console.warn('[parents/access] legacy client: code without identifier')
    return NextResponse.json({ error: 'update_required' }, { status: 400 })
  }
  if (!identifier || !code) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })

  const admin = createAdminClient()
  const { data: check, error } = await admin.rpc('parent_verify_login', { p_identifier: identifier, p_code: code, p_ip: clientIp(request) })
  if (error) return NextResponse.json({ error: 'unavailable' }, { status: 500 })

  if (!check?.ok) {
    const locked = check?.error === 'locked'
    return NextResponse.json(
      { error: locked ? 'locked' : 'invalid', retryAfterSeconds: check?.retry_after_seconds ?? null },
      { status: locked ? 429 : 401 },
    )
  }

  const { data: authUser, error: authError } = await admin.auth.admin.getUserById(check.auth_user_id)
  if (authError || !authUser?.user?.email) return NextResponse.json({ error: 'unavailable' }, { status: 500 })

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email: authUser.user.email })
  const token = linkData?.properties?.hashed_token
  if (linkError || !token) return NextResponse.json({ error: 'unavailable' }, { status: 500 })

  return NextResponse.json({
    success: true,
    actionLink: `${APP_URL}/auth/callback?token_hash=${encodeURIComponent(token)}&type=magiclink`,
    token_hash: token, // mobile uses this directly, web ignores it
    parentName: check.full_name,
  })
}
