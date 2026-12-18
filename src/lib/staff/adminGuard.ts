import { createClient as createServiceClient, type SupabaseClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { requireActiveSubscription } from '@/lib/subscription/checkAccess'
import { NextResponse } from 'next/server'

export type OrgAdminCtx = { admin: SupabaseClient; orgId: string; userId: string; role: string }

export async function requireOrgAdmin(opts: { subscription?: boolean } = {}): Promise<OrgAdminCtx | NextResponse> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  const orgId = profile?.organization_id as string | undefined
  if (!orgId) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  if (profile?.role !== 'admin' && profile?.role !== 'school_admin') {
    return NextResponse.json({ error: 'Only administrators can manage staff invitations' }, { status: 403 })
  }

  if (opts.subscription) {
    const gate = await requireActiveSubscription(supabase, user.id)
    if (!gate.allowed) {
      return NextResponse.json({ error: gate.message, code: 'subscription_expired' }, { status: 403 })
    }
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: 'Server misconfigured: SUPABASE_SERVICE_ROLE_KEY not set' }, { status: 500 })
  }
  const admin = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  return { admin, orgId, userId: user.id, role: profile!.role as string }
}

export async function writeAudit(
  ctx: OrgAdminCtx,
  req: Request,
  action: string,
  recordId: string | null,
  data: Record<string, unknown>,
) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
  const { error } = await ctx.admin.from('audit_logs').insert({
    user_id: ctx.userId,
    action,
    table_name: 'staff_invitations',
    record_id: recordId,
    new_data: data,
    ip_address: ip,
    organization_id: ctx.orgId,
    actor_role: ctx.role,
  })
  if (error) console.error('staff invitation audit failed:', error.message)
}
