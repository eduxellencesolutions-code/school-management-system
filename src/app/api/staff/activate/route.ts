import { rateLimit } from '@/lib/security/rateLimit'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { timingSafeEqual } from 'crypto'
import { hashCode, normaliseCode, MAX_FAILED_ATTEMPTS, LOCK_MINUTES } from '@/lib/staff/invitations'

const NO_STORE = { 'Cache-Control': 'no-store' }
const GENERIC = 'That code and Staff ID do not match an active invitation. Check them, or ask your school administrator for a new code.'

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status, headers: NO_STORE })
}

export async function POST(req: Request) {
  const __rl = await rateLimit(req, 'staff-activate', 30, 900)
  if (!__rl.ok) return __rl.response
  let body: { staffNumber?: string; code?: string; password?: string }
  try { body = await req.json() } catch { return fail('Invalid request') }

  const staffNumber = String(body.staffNumber ?? '').trim()
  const code = normaliseCode(String(body.code ?? ''))
  const password = String(body.password ?? '')
  if (!staffNumber || staffNumber.length > 64 || code.length !== 10) return fail(GENERIC)

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return fail('Server misconfigured', 500)
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

  const pattern = staffNumber.replace(/[\\%_]/g, m => '\\' + m)
  const { data: found } = await admin
    .from('staff_invitations').select('*').ilike('staff_number', pattern).eq('status', 'pending')
  const candidates = (found ?? []).filter(c => String(c.staff_number).toLowerCase() === staffNumber.toLowerCase())
  if (candidates.length === 0) return fail(GENERIC)

  const now = Date.now()
  const open = candidates.filter(c => !c.locked_until || new Date(c.locked_until).getTime() <= now)
  if (open.length === 0) return fail(`Too many attempts. Try again in ${LOCK_MINUTES} minutes or ask your administrator.`, 429)

  const hash = hashCode(code)
  const match = open.find(c => same(String(c.code_hash), hash))
  if (!match) {
    for (const c of open) {
      const attempts = (c.failed_attempts ?? 0) + 1
      const lock = attempts >= MAX_FAILED_ATTEMPTS
      await admin.from('staff_invitations').update({
        failed_attempts: lock ? 0 : attempts,
        locked_until: lock ? new Date(now + LOCK_MINUTES * 60_000).toISOString() : null,
      }).eq('id', c.id).eq('status', 'pending')
    }
    return fail(GENERIC)
  }

  if (new Date(match.expires_at).getTime() <= now) {
    return fail('This invitation has expired. Ask your administrator to generate a new code.')
  }
  if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return fail('Choose a password of at least 8 characters with a small letter, a capital letter, a number and a symbol such as ! or @.')
  }
  if (password.toLowerCase() === staffNumber.toLowerCase()) return fail('Your password cannot be your Staff ID.')

  const nowIso = new Date().toISOString()
  const { data: claimed } = await admin
    .from('staff_invitations')
    .update({ status: 'redeemed', redeemed_at: nowIso, failed_attempts: 0 })
    .eq('id', match.id).eq('status', 'pending').gt('expires_at', nowIso)
    .select('id')
  if (!claimed || claimed.length === 0) return fail(GENERIC)

  const release = () => admin.from('staff_invitations')
    .update({ status: 'pending', redeemed_at: null }).eq('id', match.id)

  const org8 = String(match.organization_id).replace(/-/g, '').slice(0, 8)
  const idPart = staffNumber.toLowerCase().replace(/[^a-z0-9]/g, '') || 'staff'
  const hasEmail = !!match.email
  const signInEmail: string = match.email ?? `${idPart}.${org8}@staff.eduxellence.org`

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: signInEmail,
    password,
    email_confirm: true,
    user_metadata: { name: match.full_name, role: match.intended_role, organization_id: match.organization_id },
    app_metadata: { edux_org_id: match.organization_id, edux_role: match.intended_role },
  })
  if (createErr || !created?.user) {
    console.error('staff activation createUser failed:', createErr?.message, createErr?.status)
    await release()
    if (/password/i.test(createErr?.message ?? '')) return fail('That password is not strong enough. Use a small letter, a capital letter, a number and a symbol such as ! or @.')
    const exists = /already|registered|exists/i.test(createErr?.message ?? '')
    return fail(exists
      ? 'An account with this email already exists. Sign in instead, or ask your administrator for help.'
      : 'We could not create your account. Please try again.', exists ? 409 : 500)
  }
  const userId = created.user.id

  const { error: updateErr } = await admin.from('users').update({
    name: match.full_name,
    phone: match.phone || null,
    signature_url: match.signature_url || null,
    organization_id: match.organization_id,
    role: match.intended_role,
    invited_by: match.created_by,
    invitation_accepted_at: nowIso,
  }).eq('id', userId)
  if (updateErr) {
    console.error('staff activation users update failed:', updateErr.message)
    await admin.auth.admin.deleteUser(userId)
    await release()
    return fail('We could not finish setting up your account. Please try again.', 500)
  }

  const assignPlan = (match.assignments ?? {}) as { classTeacherOf?: string; subjects?: { subjectId: string; classId: string }[] }
  const assignRows: Record<string, unknown>[] = []
  if (assignPlan.classTeacherOf) {
    assignRows.push({ teacher_id: userId, class_id: assignPlan.classTeacherOf, role: 'class_teacher', organization_id: match.organization_id })
  }
  for (const s of assignPlan.subjects ?? []) {
    assignRows.push({ teacher_id: userId, class_id: s.classId, subject_id: s.subjectId, role: 'subject_teacher', organization_id: match.organization_id })
  }
  if (assignRows.length) {
    const { error: assignErr } = await admin.from('teacher_assignments').insert(assignRows)
    if (assignErr) console.error('staff activation assignments failed:', assignErr.message)
  }
  await admin.from('staff_invitations').update({ redeemed_user_id: userId }).eq('id', match.id)
  const { error: roleErr } = await admin.rpc('apply_invited_roles', { p_invitation_id: match.id })
  if (roleErr) console.error('staff activation role assignment failed:', roleErr.message)
  await admin.from('audit_logs').insert({
    user_id: userId,
    action: 'staff_invitation_redeemed',
    table_name: 'staff_invitations',
    record_id: match.id,
    new_data: { staff_number: match.staff_number, role: match.intended_role },
    ip_address: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    organization_id: match.organization_id,
    actor_role: match.intended_role,
  })

  return NextResponse.json({ ok: true, signInEmail, generatedEmail: !hasEmail, name: match.full_name }, { headers: NO_STORE })
}
