import { rateLimit } from '@/lib/security/rateLimit'
// FILE: src/app/api/learner/activate/route.ts
import { NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { getPortalContext } from '@/lib/domains/portalContext'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const __rl = await rateLimit(request, 'learner-activate', 30, 900)
  if (!__rl.ok) return __rl.response
  let body: any
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }

  const admissionNumber = String(body?.admissionNumber ?? '').trim()
  const token = String(body?.token ?? '').trim()
  const email = String(body?.email ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')

  if (!admissionNumber || !token || !email || !password) {
    return NextResponse.json({ error: 'Please fill in every field.' }, { status: 400 })
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 })
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'Your password must be at least 8 characters.' }, { status: 400 })
  }

  const portal = await getPortalContext()
  const organizationId = portal?.organizationId ?? null
  if (!organizationId) {
    return NextResponse.json({ error: "Open this page from your institution's student portal address." }, { status: 400 })
  }

  const admin = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const startedAt = new Date(Date.now() - 60_000).toISOString()

  const { data: check, error: rpcError } = await admin.rpc('activate_learner_account', {
    p_admission_number: admissionNumber,
    p_organization_id: organizationId,
    p_token: token,
    p_new_email: email,
    p_new_password: password,
  })
  if (rpcError) {
    return NextResponse.json({ error: 'Activation is unavailable right now. Please try again shortly.' }, { status: 500 })
  }

  const result = check as { error?: string; code?: string; learner_id?: string } | null
  if (result?.error) {
    return NextResponse.json({ error: result.error, code: result.code }, { status: result.code === 'locked' ? 429 : 400 })
  }
  const learnerId = result?.learner_id
  if (!learnerId) {
    return NextResponse.json({ error: 'Activation failed. Please try again.' }, { status: 500 })
  }

  const restoreToken = async () => {
    await admin.from('learner_activation_tokens')
      .update({ consumed_at: null })
      .eq('learner_id', learnerId)
      .gte('consumed_at', startedAt)
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { learner_id: learnerId, portal: 'student' },
  })
  if (createError || !created?.user) {
    await restoreToken()
    const taken = /already|registered|exists/i.test(createError?.message ?? '')
    return NextResponse.json(
      { error: taken ? 'That email address is already in use. Please use a different one.' : 'Could not create your account. Please try again.' },
      { status: 400 }
    )
  }

  const { error: linkError } = await admin.rpc('complete_learner_activation', {
    p_learner_id: learnerId,
    p_auth_user_id: created.user.id,
  })
  if (linkError) {
    await admin.auth.admin.deleteUser(created.user.id)
    await restoreToken()
    return NextResponse.json({ error: 'Could not finish activation. Please try again or ask your institution for a new code.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}