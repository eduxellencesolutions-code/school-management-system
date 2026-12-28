import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { AiError } from '@/lib/ai'
import * as k12 from '@/lib/ai-setup/conversation/engine'
import * as uni from '@/lib/ai-setup/university/engine'
import * as personal from '@/lib/ai-setup/personal/engine'
import { isPersonalFlow, personalFlowFor } from '@/lib/ai-setup/personal/flows'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  if (process.env.AI_SETUP_CHAT_ENABLED !== 'true') return new NextResponse('Not found', { status: 404 })
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ ok: false, error: 'Sign in first.' }, { status: 401 })

  const { data: profile } = await supabase.from('users').select('role, organization_id').eq('id', user.id).single()
  const role = String(profile?.role)
  const pf = personalFlowFor(role, (profile?.organization_id ?? null) as string | null)
  if (!pf && !['admin', 'school_admin'].includes(role)) {
    return NextResponse.json({ ok: false, error: 'Only administrators can use setup assistance.' }, { status: 403 })
  }

  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 }) }
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : ''

  try {
    const { data: srow } = sessionId ? await supabase.from('ai_setup_sessions').select('flow').eq('id', sessionId).maybeSingle() : { data: null }
    if (isPersonalFlow(srow?.flow)) {
      if (srow!.flow !== pf) throw new k12.ChatError('Setup session not found.', 404)
      const r = body?.finalize === true
        ? await personal.finalizePlan(supabase, user.id, srow!.flow, sessionId)
        : await personal.handleTurn(supabase, user.id, srow!.flow, { sessionId, message: String(body?.message ?? '') })
      return NextResponse.json({ ok: true, ...r })
    }
    const engine = srow?.flow === 'university' ? uni : k12
    if (body?.finalize === true) {
      const r = await engine.finalizePlan(supabase, user.id, sessionId)
      return NextResponse.json({ ok: true, ...r })
    }
    const r = await engine.handleTurn(supabase, user.id, { sessionId, message: String(body?.message ?? '') })
    return NextResponse.json({ ok: true, ...r })
  } catch (e) {
    if (e instanceof k12.ChatError) return NextResponse.json({ ok: false, error: e.message, gaps: e.gaps ?? [] }, { status: e.status })
    if (e instanceof AiError) {
      const text = e.code === 'rate_limited' ? 'The assistant is busy right now. Please try again in a minute.' : e.code === 'timeout' ? 'The assistant took too long. Please try again.' : 'The assistant could not answer that. Please rephrase and try again.'
      return NextResponse.json({ ok: false, code: e.code, error: text }, { status: 502 })
    }
    console.error('ai-setup chat error', e)
    return NextResponse.json({ ok: false, error: 'Something went wrong.' }, { status: 500 })
  }
}
