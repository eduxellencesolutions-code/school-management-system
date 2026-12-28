import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { resolveSetupFlow } from '@/lib/setup-flow/resolve'

export const dynamic = 'force-dynamic'

const MARKS: Record<string, string> = { roles: 'roles_reviewed', addons: 'addons_reviewed', wallet: 'wallet_reviewed' }

export async function GET() {
  const supabase = await createClient()
  const state = await resolveSetupFlow(supabase)
  return NextResponse.json(state, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: Request) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 })
  const body: any = await req.json().catch(() => ({}))
  const action = String(body?.action ?? '')
  const state = await resolveSetupFlow(supabase)
  if (!state.flow) return NextResponse.json({ error: 'There is no setup guide for this account.' }, { status: 400 })

  let stepKey = ''
  let markFlow: string = state.flow
  if (action === 'skip') {
    const step = state.steps.find((s) => s.key === String(body?.stepKey ?? ''))
    if (!step || !step.skippable || step.done) return NextResponse.json({ error: 'That step cannot be skipped.' }, { status: 400 })
    stepKey = step.key
  } else if (action === 'dismiss') {
    if (!state.essentialsDone) return NextResponse.json({ error: 'Finish the required steps first.' }, { status: 400 })
    stepKey = '__dismissed__'
  } else if (action === 'confirm') {
    const key = String(body?.stepKey ?? '')
    const mark = MARKS[key]
    if (!mark || !state.steps.some((s) => s.key === key)) return NextResponse.json({ error: 'That step cannot be confirmed this way.' }, { status: 400 })
    stepKey = mark
    markFlow = 'org'
  } else {
    return NextResponse.json({ error: 'Unknown action.' }, { status: 400 })
  }

  const { error } = await supabase
    .from('setup_flow_skips')
    .upsert({ user_id: user.id, flow: markFlow, step_key: stepKey }, { onConflict: 'user_id,flow,step_key' })
  if (error) return NextResponse.json({ error: 'Could not save that.' }, { status: 500 })

  const fresh = await resolveSetupFlow(supabase)
  return NextResponse.json(fresh, { headers: { 'Cache-Control': 'no-store' } })
}