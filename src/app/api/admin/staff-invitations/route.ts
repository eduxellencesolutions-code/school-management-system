import { NextResponse } from 'next/server'
import { requireOrgAdmin, writeAudit } from '@/lib/staff/adminGuard'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { checkPlanLimit } from '@/lib/subscription/checkPlanLimit'
import { hasFeature } from '@/lib/plans/gating'
import { effectivePlanFor } from '@/lib/plans/config'
import {
  STAFF_INVITE_ROLES, MAX_BATCH, PUBLIC_COLUMNS,
  generateCode, hashCode, expiryFromDays, effectiveStatus,
} from '@/lib/staff/invitations'

const NO_STORE = { 'Cache-Control': 'no-store' }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Rec = { name?: string; email?: string; phone?: string; staffNumber?: string; role?: string }
type Problem = { row: number; name: string; reason: string }

export async function GET() {
  const ctx = await requireOrgAdmin()
  if (ctx instanceof NextResponse) return ctx
  const { data, error } = await ctx.admin
    .from('staff_invitations')
    .select(PUBLIC_COLUMNS)
    .eq('organization_id', ctx.orgId)
    .order('created_at', { ascending: false })
    .limit(2000)
  if (error) return NextResponse.json({ error: 'Could not load invitations' }, { status: 500 })
  const rows = (data ?? []).map(r => ({ ...r, effective_status: effectiveStatus(r) }))
  return NextResponse.json({ invitations: rows }, { headers: NO_STORE })
}

export async function POST(req: Request) {
  const ctx = await requireOrgAdmin({ subscription: true })
  if (ctx instanceof NextResponse) return ctx

  const supabase = await createServerClient()
  const { data: org } = await supabase.from('organizations').select('subscription_plan, type').eq('id', ctx.orgId).single()
  const plan = effectivePlanFor(org?.type, org?.subscription_plan)
  if (!hasFeature(plan, 'teacherManagement')) {
    return NextResponse.json({ error: 'Teacher management is not available on your current plan.' }, { status: 403 })
  }
  const limit = await checkPlanLimit(supabase, ctx.userId, 'maxTeachers')
  if (!limit.allowed) {
    return NextResponse.json({ error: limit.message, code: limit.code, params: limit.params }, { status: 403 })
  }

  let body: { records?: Rec[]; expiresInDays?: number }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }) }
  const records = Array.isArray(body.records) ? body.records : []
  if (records.length === 0) return NextResponse.json({ error: 'No staff records supplied' }, { status: 400 })
  if (records.length > MAX_BATCH) {
    return NextResponse.json({ error: `A single batch can hold at most ${MAX_BATCH} staff` }, { status: 400 })
  }

  const rejected: Problem[] = []
  const duplicates: Problem[] = []
  const valid: { row: number; name: string; email: string | null; phone: string | null; staffNumber: string; role: string }[] = []
  const seenNumbers = new Set<string>()
  const seenEmails = new Set<string>()

  records.forEach((r, i) => {
    const row = i + 1
    const name = String(r.name ?? '').trim()
    const staffNumber = String(r.staffNumber ?? '').trim()
    const email = String(r.email ?? '').trim().toLowerCase() || null
    const phoneRaw = String(r.phone ?? '').trim()
    const phone = phoneRaw ? phoneRaw.replace(/[\s()-]/g, '') : null
    const role = String(r.role ?? '').trim().toLowerCase()

    if (name.length < 2) return rejected.push({ row, name, reason: 'Name is required' })
    if (!staffNumber) return rejected.push({ row, name, reason: 'Staff ID is required' })
    if (!(STAFF_INVITE_ROLES as readonly string[]).includes(role)) {
      return rejected.push({ row, name, reason: `Role must be one of: ${STAFF_INVITE_ROLES.join(', ')}` })
    }
    if (email && !EMAIL_RE.test(email)) return rejected.push({ row, name, reason: 'Email address is not valid' })
    if (phone && !/^\+?\d{7,15}$/.test(phone)) return rejected.push({ row, name, reason: 'Phone number is not valid' })

    const nKey = staffNumber.toLowerCase()
    if (seenNumbers.has(nKey)) return duplicates.push({ row, name, reason: 'Staff ID repeated in this file' })
    if (email && seenEmails.has(email)) return duplicates.push({ row, name, reason: 'Email repeated in this file' })
    seenNumbers.add(nKey)
    if (email) seenEmails.add(email)
    valid.push({ row, name, email, phone, staffNumber, role })
  })

  // Existing pending invitations in this school
  const { data: pending } = await ctx.admin
    .from('staff_invitations')
    .select('staff_number, email')
    .eq('organization_id', ctx.orgId)
    .eq('status', 'pending')
  const pendingNumbers = new Set((pending ?? []).map(p => String(p.staff_number).toLowerCase()))
  const pendingEmails = new Set((pending ?? []).map(p => (p.email ? String(p.email).toLowerCase() : '')).filter(Boolean))

  // Existing accounts
  const emails = valid.map(v => v.email).filter((e): e is string => !!e)
  const existing = new Map<string, string | null>()
  if (emails.length) {
    const { data: users } = await ctx.admin.from('users').select('email, organization_id').in('email', emails)
    for (const u of users ?? []) existing.set(String(u.email).toLowerCase(), u.organization_id as string | null)
  }

  const toCreate: typeof valid = []
  for (const v of valid) {
    if (pendingNumbers.has(v.staffNumber.toLowerCase())) {
      duplicates.push({ row: v.row, name: v.name, reason: 'A pending invitation already exists for this Staff ID' }); continue
    }
    if (v.email && pendingEmails.has(v.email)) {
      duplicates.push({ row: v.row, name: v.name, reason: 'A pending invitation already exists for this email' }); continue
    }
    if (v.email && existing.has(v.email)) {
      const theirOrg = existing.get(v.email)
      if (theirOrg === ctx.orgId) {
        duplicates.push({ row: v.row, name: v.name, reason: 'This person already has an account in your school' })
      } else {
        rejected.push({ row: v.row, name: v.name, reason: 'This email already belongs to an account at another institution' })
      }
      continue
    }
    toCreate.push(v)
  }

  const expiresAt = expiryFromDays(body.expiresInDays)
  const prepared = toCreate.map(v => {
    const code = generateCode()
    return { v, code, row: {
      organization_id: ctx.orgId,
      full_name: v.name,
      staff_number: v.staffNumber,
      email: v.email,
      phone: v.phone,
      intended_role: v.role,
      code_hash: hashCode(code),
      expires_at: expiresAt.toISOString(),
      created_by: ctx.userId,
    } }
  })

  const created: { id: string; name: string; staffNumber: string; role: string; code: string; expiresAt: string }[] = []
  if (prepared.length) {
    const { data: inserted, error } = await ctx.admin
      .from('staff_invitations')
      .insert(prepared.map(p => p.row))
      .select('id, staff_number')
    if (error || !inserted) {
      return NextResponse.json({ error: 'Could not create invitations. Nothing was saved. Please try again.' }, { status: 500 })
    }
    const idByNumber = new Map(inserted.map(r => [String(r.staff_number).toLowerCase(), r.id as string]))
    for (const p of prepared) {
      created.push({
        id: idByNumber.get(p.v.staffNumber.toLowerCase()) ?? '',
        name: p.v.name, staffNumber: p.v.staffNumber, role: p.v.role,
        code: p.code, expiresAt: expiresAt.toISOString(),
      })
    }
    await writeAudit(ctx, req, 'staff_invitations_created', null, {
      count: created.length, invitation_ids: created.map(c => c.id), expires_at: expiresAt.toISOString(),
    })
  }

  return NextResponse.json({
    summary: { received: records.length, created: created.length, duplicates: duplicates.length, rejected: rejected.length },
    created, duplicates, rejected,
  }, { headers: NO_STORE })
}
