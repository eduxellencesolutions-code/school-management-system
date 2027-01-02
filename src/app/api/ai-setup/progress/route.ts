import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveSetupFlow } from '@/lib/setup-flow/resolve'

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await createClient()
  const flow = await resolveSetupFlow(supabase)
  if (!flow.flow || !flow.applicable) return NextResponse.json({ ok: true, applicable: false })
  const remaining = flow.steps
    .filter((s) => !s.done)
    .map((s) => ({ key: s.key, title: s.title, why: s.why, detail: s.detail, route: s.route, required: s.required, skipped: s.skipped }))
  return NextResponse.json({ ok: true, applicable: true, label: flow.label, percent: flow.percent, doneCount: flow.doneCount, total: flow.total, remaining })
}