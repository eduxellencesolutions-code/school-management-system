import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { findGaps, type Draft } from '@/lib/ai-setup/conversation/gaps'
import { findUniGaps, type UniDraft } from '@/lib/ai-setup/university/gaps'
import { isPersonalFlow, personalFlowFor, personalGaps, type PersonalFlow } from '@/lib/ai-setup/personal/flows'

export const dynamic = 'force-dynamic'

type Flow = 'k12' | 'university' | PersonalFlow

async function guard() {
  if (process.env.AI_SETUP_CHAT_ENABLED !== 'true') return { res: new NextResponse('Not found', { status: 404 }) }
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return { res: NextResponse.json({ ok: false, error: 'Sign in first.' }, { status: 401 }) }
  const { data: profile } = await supabase.from('users').select('role, organization_id').eq('id', user.id).single()
  const role = String(profile?.role)
  const pf = personalFlowFor(role, (profile?.organization_id ?? null) as string | null)
  if (pf) return { supabase, user, orgId: null as string | null, flow: pf as Flow }
  if (!['admin', 'school_admin'].includes(role)) {
    return { res: NextResponse.json({ ok: false, error: 'Only administrators can use setup assistance.' }, { status: 403 }) }
  }
  const orgId = (profile?.organization_id ?? null) as string | null
  let flow: Flow = 'k12'
  if (orgId) {
    const { data: org } = await supabase.from('organizations').select('type').eq('id', orgId).maybeSingle()
    if (String(org?.type) === 'university') flow = 'university'
  }
  return { supabase, user, orgId, flow }
}

function shape(session: any, messages: { role: string; content: string }[], flow: Flow, planItems: any[] = []) {
  const draft = session.progress?.conversation?.draft ?? {}
  const planId = (session.progress?.conversation?.planId ?? null) as string | null
  const personal = isPersonalFlow(flow)
  return {
    id: session.id as string,
    flow,
    status: session.status as string,
    planId,
    reviewUrl: planId && !personal ? (flow === 'university' ? `/settings/ai-setup/review-university/${planId}` : `/settings/ai-setup/review/${planId}`) : null,
    planItems,
    messages: messages.filter((m) => m.role === 'user' || m.role === 'assistant'),
    draft,
    gaps: personal ? personalGaps(flow as PersonalFlow, draft) : flow === 'university' ? findUniGaps(draft as UniDraft) : findGaps(draft as Draft),
  }
}

async function itemsFor(supabase: any, flow: Flow, planId: string | null) {
  if (!planId || !isPersonalFlow(flow)) return []
  const { data } = await supabase.from('ai_setup_plan_items').select('stage_key, payload').eq('plan_id', planId)
  return data ?? []
}

export async function GET() {
  const g = await guard()
  if ('res' in g) return g.res
  const { supabase, user, flow } = g
  const { data: rows } = await supabase
    .from('ai_setup_sessions')
    .select('id, status, progress')
    .eq('owner_user_id', user.id)
    .eq('flow', flow)
    .in('status', ['interviewing', 'plan_ready'])
    .order('updated_at', { ascending: false })
    .limit(1)
  const session = rows?.[0]
  if (!session) return NextResponse.json({ ok: true, session: null, flow })
  const { data: msgs } = await supabase.from('ai_setup_messages').select('role, content').eq('session_id', session.id).order('created_at', { ascending: true }).limit(200)
  const items = await itemsFor(supabase, flow, session.progress?.conversation?.planId ?? null)
  return NextResponse.json({ ok: true, session: shape(session, msgs ?? [], flow, items) })
}

export async function POST(req: Request) {
  const g = await guard()
  if ('res' in g) return g.res
  const { supabase, user, orgId, flow } = g
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 }) }

  if (body?.action === 'abandon') {
    const id = typeof body.sessionId === 'string' ? body.sessionId : ''
    if (!id) return NextResponse.json({ ok: false, error: 'sessionId is required.' }, { status: 400 })
    const { error } = await supabase.from('ai_setup_sessions').update({ status: 'abandoned', updated_at: new Date().toISOString() }).eq('id', id).eq('owner_user_id', user.id)
    if (error) return NextResponse.json({ ok: false, error: 'Could not close that setup.' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  if (body?.action === 'start') {
    let progress: any = {}
    let gated = false
    if (!isPersonalFlow(flow)) {
      const { data: gate } = await (supabase as any).rpc('campus_gate_status')
      if (gate && gate.confirmed === false) { progress = { conversation: { draft: { campuses: { required: true } } } }; gated = true }
    }
    const { data, error } = await supabase
      .from('ai_setup_sessions')
      .insert({ organization_id: orgId, owner_user_id: user.id, flow, status: 'interviewing', progress })
      .select('id, status, progress')
      .single()
    if (error || !data) return NextResponse.json({ ok: false, error: 'Could not start a new setup.' }, { status: 500 })
    const opening = [] as { role: string; content: string }[]
    if (gated) {
      const content = 'Before we set anything up: does your institution operate from one campus or multiple campuses?'
      await supabase.from('ai_setup_messages').insert({ session_id: data.id, role: 'assistant', content })
      opening.push({ role: 'assistant', content })
    }
    return NextResponse.json({ ok: true, session: shape(data, opening, flow) })
  }
  return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 })
}
