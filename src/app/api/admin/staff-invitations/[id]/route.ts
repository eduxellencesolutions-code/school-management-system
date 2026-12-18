import { NextResponse } from 'next/server'
import { requireOrgAdmin, writeAudit } from '@/lib/staff/adminGuard'
import { emailInvitations, smsInvitations, type DeliveryResult } from '@/lib/staff/notify'
import { generateCode, hashCode, expiryFromDays } from '@/lib/staff/invitations'

export const maxDuration = 60

const NO_STORE = { 'Cache-Control': 'no-store' }
type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx2: Ctx) {
  const ctx = await requireOrgAdmin({ subscription: true })
  if (ctx instanceof NextResponse) return ctx
  const { id } = await ctx2.params

  let body: { action?: string; expiresInDays?: number; send?: { email?: boolean; sms?: boolean } }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }) }
  const action = body.action
  if (action !== 'revoke' && action !== 'reissue') {
    return NextResponse.json({ error: 'Action must be revoke or reissue' }, { status: 400 })
  }

  const { data: inv } = await ctx.admin
    .from('staff_invitations')
    .select('*')
    .eq('id', id)
    .eq('organization_id', ctx.orgId)
    .maybeSingle()
  if (!inv) return NextResponse.json({ error: 'Invitation not found' }, { status: 404 })
  if (inv.status === 'redeemed') {
    return NextResponse.json({ error: 'This invitation has already been used' }, { status: 409 })
  }

  if (inv.status === 'pending') {
    const { error } = await ctx.admin
      .from('staff_invitations')
      .update({ status: 'revoked', revoked_at: new Date().toISOString(), revoked_by: ctx.userId })
      .eq('id', id).eq('organization_id', ctx.orgId).eq('status', 'pending')
    if (error) return NextResponse.json({ error: 'Could not revoke the invitation' }, { status: 500 })
  }

  if (action === 'revoke') {
    await writeAudit(ctx, req, 'staff_invitation_revoked', id, { staff_number: inv.staff_number })
    return NextResponse.json({ ok: true }, { headers: NO_STORE })
  }

  const code = generateCode()
  const expiresAt = expiryFromDays(body.expiresInDays)
  const { data: fresh, error: insErr } = await ctx.admin
    .from('staff_invitations')
    .insert({
      organization_id: ctx.orgId,
      full_name: inv.full_name,
      staff_number: inv.staff_number,
      email: inv.email,
      phone: inv.phone,
      intended_role: inv.intended_role,
      code_hash: hashCode(code),
      expires_at: expiresAt.toISOString(),
      reissued_from: id,
      created_by: ctx.userId,
    })
    .select('id')
    .single()
  if (insErr || !fresh) {
    return NextResponse.json({ error: 'The old code was cancelled but a new one could not be created. Please try again.' }, { status: 500 })
  }
  await writeAudit(ctx, req, 'staff_invitation_reissued', fresh.id as string, { replaced: id, staff_number: inv.staff_number })
  const delivery: DeliveryResult[] = []
  if (body.send?.email || body.send?.sms) {
    const item = {
      id: fresh.id as string, name: inv.full_name, staffNumber: inv.staff_number, email: inv.email,
      phone: inv.phone ?? null, code, expiresAt: expiresAt.toISOString(),
    }
    const origin = new URL(req.url).origin
    if (body.send?.email) delivery.push(...await emailInvitations(ctx, req, [item], origin))
    if (body.send?.sms) delivery.push(...await smsInvitations(ctx, req, [item], origin))
  }
  return NextResponse.json({
    delivery,
    created: { id: fresh.id, name: inv.full_name, staffNumber: inv.staff_number, role: inv.intended_role, code, expiresAt: expiresAt.toISOString() },
  }, { headers: NO_STORE })
}
