import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { canCreateAcademicSession } from '@/lib/plans/gating'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!profile?.organization_id || !['admin', 'school_admin'].includes(String(profile.role))) {
    return NextResponse.json({ error: 'Only a school administrator can create a new academic session' }, { status: 403 })
  }

  let body: any = {}
  try { body = await request.json() } catch {}
  const transitionId = typeof body.transition_id === 'string' ? body.transition_id : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const terms = Array.isArray(body.terms) ? body.terms : []
  if (!transitionId || !name || terms.length === 0) {
    return NextResponse.json({ error: 'Enter the session name and at least one term' }, { status: 400 })
  }

  // A retry for a session that already exists must not be blocked by the plan limit.
  const { data: existing } = await supabase
    .from('academic_transitions').select('new_session_id').eq('id', transitionId).eq('organization_id', profile.organization_id).maybeSingle()
  if (!existing?.new_session_id) {
    const { data: org } = await supabase.from('organizations').select('subscription_plan').eq('id', profile.organization_id).single()
    const gate = await canCreateAcademicSession(org?.subscription_plan ?? 'free', { type: 'org', orgId: profile.organization_id })
    if (!gate.allowed) {
      return NextResponse.json({ error: String(gate.reason ?? 'Your plan does not allow another academic session.') }, { status: 402 })
    }
  }

  const { data, error } = await supabase.rpc('create_next_session', {
    p_transition: transitionId,
    p_name: name,
    p_start: body.start_date || null,
    p_end: body.end_date || null,
    p_terms: terms,
  })
  if (error) {
    const friendly = error.code === 'P0001'
    if (!friendly) console.error('[term-closure] create_next_session failed:', error.message)
    return NextResponse.json(
      { error: friendly ? error.message : 'Could not create the session. Please try again.' },
      { status: friendly ? 409 : error.code === '42501' ? 403 : 500 },
    )
  }
  return NextResponse.json(data)
}