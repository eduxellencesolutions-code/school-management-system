import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { runK12Stage } from '@/lib/ai-setup/k12/executor'
import { runUniversityStage } from '@/lib/ai-setup/university/executor'
import { runPersonalStage } from '@/lib/ai-setup/personal/executor'
import { isPersonalFlow } from '@/lib/ai-setup/personal/flows'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 })
  const body: any = await req.json().catch(() => ({}))
  const planId = String(body.planId ?? '')

  const { data: pl } = planId ? await supabase.from('ai_setup_plans').select('session_id').eq('id', planId).maybeSingle() : { data: null }
  const { data: se } = pl?.session_id ? await supabase.from('ai_setup_sessions').select('flow, owner_user_id').eq('id', pl.session_id).maybeSingle() : { data: null }
  const flow = se?.flow
  if (isPersonalFlow(flow)) {
    if (se?.owner_user_id !== user.id) return NextResponse.json({ ok: false, error: 'Plan not found.' }, { status: 404 })
    if (body.dryRun === false) return NextResponse.json({ ok: false, error: 'Use the plan apply step to save changes.' }, { status: 400 })
  }
  const run = isPersonalFlow(flow)
    ? (db: any, u: string, p: string, s: string, pay: unknown, d: boolean) => runPersonalStage(db, u, p, s, pay, d, flow)
    : flow === 'university' ? runUniversityStage : runK12Stage

  const res = await run(supabase, user.id, planId, String(body.stage ?? ''), body.payload, body.dryRun !== false)
  return NextResponse.json(res, { status: res.ok ? 200 : 400, headers: { 'Cache-Control': 'no-store' } })
}
