import { NextResponse } from 'next/server'
import { requireOrgAdmin, writeAudit } from '@/lib/staff/adminGuard'
import { emailInvitations, smsInvitations, type DeliveryResult } from '@/lib/staff/notify'
import { randomBytes } from 'node:crypto'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { checkPlanLimit } from '@/lib/subscription/checkPlanLimit'
import { hasFeature } from '@/lib/plans/gating'
import { effectivePlanFor } from '@/lib/plans/config'
import {
  STAFF_INVITE_ROLES, MAX_BATCH, PUBLIC_COLUMNS,
  generateCode, hashCode, expiryFromDays, effectiveStatus,
} from '@/lib/staff/invitations'

export const maxDuration = 60

const NO_STORE = { 'Cache-Control': 'no-store' }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Assign = { classTeacherOf?: string; subjectIds?: string[]; subjectGroupMap?: Record<string, string> }
type Rec = {
  name?: string; email?: string; phone?: string; staffNumber?: string; role?: string
  autoStaffNumber?: boolean; assignments?: Assign; signatureUrl?: string
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STAFF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
function genStaffNumber() {
  let s = ''
  for (const x of randomBytes(6)) s += STAFF_ALPHABET[x % STAFF_ALPHABET.length]
  return 'STF-' + s
}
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
  if (org?.type !== 'university' && !hasFeature(plan, 'teacherManagement')) {
    return NextResponse.json({ error: 'Teacher management is not available on your current plan.' }, { status: 403 })
  }
  const limit = await checkPlanLimit(supabase, ctx.userId, 'maxTeachers')
  if (!limit.allowed) {
    return NextResponse.json({ error: limit.message, code: limit.code, params: limit.params }, { status: 403 })
  }

  let body: { records?: Rec[]; expiresInDays?: number; send?: { email?: boolean; sms?: boolean } }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }) }
  const records = Array.isArray(body.records) ? body.records : []
  if (records.length === 0) return NextResponse.json({ error: 'No staff records supplied' }, { status: 400 })
  if (records.length > MAX_BATCH) {
    return NextResponse.json({ error: `A single batch can hold at most ${MAX_BATCH} staff` }, { status: 400 })
  }

  const rejected: Problem[] = []
  const duplicates: Problem[] = []
  const valid: { row: number; name: string; email: string | null; phone: string | null; staffNumber: string; role: string; assignments: Record<string, unknown>; signatureUrl: string | null }[] = []
  const seenNumbers = new Set<string>()
  const seenEmails = new Set<string>()

  const wantedGroups = new Set<string>(), wantedSubjects = new Set<string>()
  for (const rec of records) {
    const a = rec.assignments
    if (!a) continue
    if (a.classTeacherOf) wantedGroups.add(String(a.classTeacherOf))
    for (const s of (a.subjectIds ?? []).slice(0, 60)) {
      wantedSubjects.add(String(s))
      const g = a.subjectGroupMap?.[s]
      if (g) wantedGroups.add(String(g))
    }
  }
  const okGroups = new Set<string>(), okSubjects = new Set<string>()
  const gl = [...wantedGroups].filter(x => UUID_RE.test(x))
  const sl = [...wantedSubjects].filter(x => UUID_RE.test(x))
  if (gl.length) {
    const { data } = await ctx.admin.from('groups').select('id').eq('organization_id', ctx.orgId).in('id', gl)
    for (const g of data ?? []) okGroups.add(String(g.id))
  }
  if (sl.length) {
    const { data } = await ctx.admin.from('subjects').select('id').eq('organization_id', ctx.orgId).in('id', sl)
    for (const s of data ?? []) okSubjects.add(String(s.id))
  }
  const sigPrefix = `signatures/${ctx.orgId}/`

  records.forEach((r, i) => {
    const row = i + 1
    const name = String(r.name ?? '').trim()
    const staffNumber = String(r.staffNumber ?? '').trim() || (r.autoStaffNumber ? genStaffNumber() : '')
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

    let assignments: Record<string, unknown> = {}
    const a = r.assignments
    if (a && (a.classTeacherOf || (a.subjectIds ?? []).length)) {
      if (role === 'principal') return rejected.push({ row, name, reason: 'Principals do not take class or subject assignments' })
      const subjectIds = [...new Set((a.subjectIds ?? []).map(String))].slice(0, 60)
      if (a.classTeacherOf && !okGroups.has(String(a.classTeacherOf))) {
        return rejected.push({ row, name, reason: 'The selected class is not in your school' })
      }
      const subjects: { subjectId: string; classId: string }[] = []
      for (const sid of subjectIds) {
        const gid = String(a.subjectGroupMap?.[sid] ?? '')
        if (!okSubjects.has(sid) || !okGroups.has(gid)) {
          return rejected.push({ row, name, reason: 'A selected subject or its class is not in your school' })
        }
        subjects.push({ subjectId: sid, classId: gid })
      }
      assignments = { ...(a.classTeacherOf ? { classTeacherOf: String(a.classTeacherOf) } : {}), subjects }
    }
    const signatureUrl = String(r.signatureUrl ?? '').trim() || null
    if (signatureUrl && (!signatureUrl.startsWith(sigPrefix) || signatureUrl.includes('..'))) {
      return rejected.push({ row, name, reason: 'Signature must be uploaded through the form' })
    }

    const nKey = staffNumber.toLowerCase()
    if (seenNumbers.has(nKey)) return duplicates.push({ row, name, reason: 'Staff ID repeated in this file' })
    if (email && seenEmails.has(email)) return duplicates.push({ row, name, reason: 'Email repeated in this file' })
    seenNumbers.add(nKey)
    if (email) seenEmails.add(email)
    valid.push({ row, name, email, phone, staffNumber, role, assignments, signatureUrl })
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
      assignments: v.assignments,
      signature_url: v.signatureUrl,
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

  const delivery: DeliveryResult[] = []
  if ((body.send?.email || body.send?.sms) && created.length) {
    const byNumber = new Map(valid.map(v => [v.staffNumber.toLowerCase(), v]))
    const items = created.map(x => {
      const v = byNumber.get(x.staffNumber.toLowerCase())
      return { id: x.id, name: x.name, staffNumber: x.staffNumber, code: x.code, expiresAt: x.expiresAt,
        email: v?.email ?? null, phone: v?.phone ?? null }
    })
    const origin = new URL(req.url).origin
    if (body.send?.email) delivery.push(...await emailInvitations(ctx, req, items, origin))
    if (body.send?.sms) delivery.push(...await smsInvitations(ctx, req, items, origin))
  }

  return NextResponse.json({
    summary: { received: records.length, created: created.length, duplicates: duplicates.length, rejected: rejected.length },
    created, duplicates, rejected, delivery,
  }, { headers: NO_STORE })
}
