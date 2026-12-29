import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { runPersonalStage } from '@/lib/ai-setup/personal/executor'
import { PERSONAL, isPersonalFlow } from '@/lib/ai-setup/personal/flows'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  if (process.env.AI_SETUP_CHAT_ENABLED !== 'true') return new NextResponse('Not found', { status: 404 })
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ ok: false, error: 'Sign in first.' }, { status: 401 })
  const body: any = await req.json().catch(() => ({}))
  const planId = String(body.planId ?? '')
  const { data: plan } = planId ? await supabase.from('ai_setup_plans').select('id, session_id, status').eq('id', planId).maybeSingle() : { data: null }
  const { data: session } = plan ? await supabase.from('ai_setup_sessions').select('id, flow, owner_user_id').eq('id', plan.session_id).maybeSingle() : { data: null }
  if (!plan || !session || session.owner_user_id !== user.id || !isPersonalFlow(session.flow)) {
    return NextResponse.json({ ok: false, error: 'Plan not found.' }, { status: 404 })
  }
  if (plan.status === 'applied') return NextResponse.json({ ok: true, allOk: true, results: [], already: true })
  const flow = session.flow
  const { data: items } = await supabase.from('ai_setup_plan_items').select('stage_key, payload').eq('plan_id', plan.id)

  await supabase.from('ai_setup_plans').update({ status: 'approved', approved_by: user.id, approved_at: new Date().toISOString() }).eq('id', plan.id)

  const results: any[] = []
  let allOk = true
  for (const stage of PERSONAL[flow].order) {
    const item = (items ?? []).find((i: any) => i.stage_key === stage)
    if (!item) continue
    const r = await runPersonalStage(supabase, user.id, plan.id, stage, item.payload, false, flow)
    results.push(r)
    if (!r.ok || r.verified === false) { allOk = false; break }
  }
  if (allOk) {
    await supabase.from('ai_setup_plans').update({ status: 'applied' }).eq('id', plan.id)
    await supabase.from('ai_setup_sessions').update({ status: 'applied', updated_at: new Date().toISOString() }).eq('id', session.id)
  }
  return NextResponse.json({ ok: true, allOk, results })
}
