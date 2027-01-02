import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'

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
  const { data: p } = await admin.from('parent_accounts').select('access_code, access_code_active').eq('id', parentId).maybeSingle()
  if (!p?.access_code) return NextResponse.json({ error: 'This parent has no access code yet.' }, { status: 404 })
  return NextResponse.json({ accessCode: p.access_code, active: !!p.access_code_active })
}
