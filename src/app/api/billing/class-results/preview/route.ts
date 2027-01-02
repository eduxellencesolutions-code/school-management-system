import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { ensureFreshFx } from '@/lib/billing/fx'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (!profile?.organization_id) return NextResponse.json({ error: 'User not linked to organization' }, { status: 400 })

  let body: { group_ids?: unknown } = {}
  try { body = await request.json() } catch {}
  const ids = Array.isArray(body.group_ids) ? (body.group_ids as unknown[]).filter((x): x is string => typeof x === 'string') : []
  if (ids.length === 0) return NextResponse.json({ error: 'Select at least one class' }, { status: 400 })
  await ensureFreshFx(profile.organization_id).catch((e) => console.error('[fx] refresh failed:', e))

  const { data, error } = await supabase.rpc('preview_class_payment', { p_org: profile.organization_id, p_group_ids: ids })
  if (error) {
    const friendly = error.code === 'P0001'
    if (!friendly) console.error('[class-billing] preview failed:', error.message)
    return NextResponse.json(
      { error: friendly ? error.message : 'Could not complete this request. Please try again.' },
      { status: friendly ? 409 : error.code === '42501' ? 403 : 500 },
    )
  }
  return NextResponse.json(data)
}