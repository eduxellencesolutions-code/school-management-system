import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'

// GET /api/admin/parents/[parentId]/code
// Reports whether the parent has an active access code and when it expires. Codes are stored only as hashes and are
// never returned to anyone; the parent receives a new one by SMS.
export async function GET(_req: Request, { params }: { params: Promise<{ parentId: string }> }) {
  const { parentId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(parentId)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const { data: orgId } = await supabase.rpc('parent_link_org')
  if (!orgId) return NextResponse.json({ error: 'You do not have permission to manage parent accounts.' }, { status: 403 })

  const admin = createAdminClient()
  const { data: links } = await admin.from('parent_learner_links').select('learner_id').eq('parent_id', parentId).limit(100)
  const ids = (links ?? []).map((l: any) => l.learner_id)
  if (ids.length === 0) return NextResponse.json({ error: 'Parent not found' }, { status: 404 })
  const { data: mine } = await admin.from('learners').select('id').in('id', ids).eq('organization_id', orgId).limit(1)
  if (!mine || mine.length === 0) return NextResponse.json({ error: 'Parent does not belong to your organization' }, { status: 403 })

  const { data: p } = await admin.from('parent_accounts').select('access_code_active').eq('id', parentId).maybeSingle()
  const { data: c } = await (admin as any)
    .from('parent_access_codes').select('expires_at, issued_at, last_used_at')
    .eq('parent_id', parentId).is('revoked_at', null).maybeSingle()

  const status = !c ? 'none' : new Date(c.expires_at).getTime() <= Date.now() ? 'expired' : 'active'
  return NextResponse.json({
    status,
    expiresAt: c?.expires_at ?? null,
    lastUsedAt: c?.last_used_at ?? null,
    portalActive: !!p?.access_code_active,
  })
}
