import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { ensureParentForLearner, normalizeGuardianPhone } from '@/lib/parents/guardianAccounts'

export const dynamic = 'force-dynamic'

async function context() {
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return { error: NextResponse.json({ error: 'Not authenticated' }, { status: 401 }) }
  const { data: row } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!row?.organization_id || !['admin', 'school_admin'].includes(String(row.role))) {
    return { error: NextResponse.json({ error: 'Only school admins can manage parent accounts' }, { status: 403 }) }
  }
  return { supabase, orgId: row.organization_id as string }
}

async function findCandidates(orgId: string) {
  const admin = createAdminClient()
  const { data: org } = await admin.from('organizations').select('billing_country').eq('id', orgId).maybeSingle()
  const { data: kids } = await admin
    .from('learners')
    .select('id, first_name, last_name, admission_number, group_id, guardian_name, guardian_phone')
    .eq('organization_id', orgId)
    .eq('is_active', true)
    .not('guardian_phone', 'is', null)
    .not('guardian_name', 'is', null)
    .limit(2000)
  const withGuardian = (kids ?? []).filter((k: any) => String(k.guardian_name).trim() && normalizeGuardianPhone(k.guardian_phone, org?.billing_country ?? 'NG'))
  const linked = new Set<string>()
  for (let i = 0; i < withGuardian.length; i += 150) {
    const chunk = withGuardian.slice(i, i + 150).map((k: any) => k.id)
    const { data: links } = await admin.from('parent_learner_links').select('learner_id').in('learner_id', chunk)
    ;(links ?? []).forEach((x: any) => linked.add(x.learner_id))
  }
  const pending = withGuardian.filter((k: any) => !linked.has(k.id))
  const groupIds = Array.from(new Set(pending.map((k: any) => k.group_id).filter(Boolean)))
  const { data: groups } = groupIds.length ? await admin.from('groups').select('id, name').in('id', groupIds) : { data: [] as any[] }
  const gName = new Map<string, string>((groups ?? []).map((g: any) => [g.id, g.name]))
  return pending.map((k: any) => ({
    learnerId: k.id,
    studentName: `${k.first_name} ${k.last_name}`,
    admissionNumber: k.admission_number,
    className: gName.get(k.group_id) ?? null,
    guardianName: String(k.guardian_name).trim(),
    guardianPhone: k.guardian_phone,
  }))
}

export async function GET() {
  const ctx = await context()
  if ('error' in ctx) return ctx.error
  return NextResponse.json({ candidates: await findCandidates(ctx.orgId) })
}

export async function POST(request: Request) {
  const ctx = await context()
  if ('error' in ctx) return ctx.error
  let body: { learnerIds?: unknown } = {}
  try { body = await request.json() } catch {}
  const all = await findCandidates(ctx.orgId)
  const wanted = Array.isArray(body.learnerIds) ? new Set((body.learnerIds as unknown[]).filter((x): x is string => typeof x === 'string')) : null
  const targets = (wanted ? all.filter((c: any) => wanted.has(c.learnerId)) : all).slice(0, 200)

  let created = 0, skipped = 0, failed = 0
  const problems: string[] = []
  for (const t of targets) {
    const r = await ensureParentForLearner(ctx.supabase, t.learnerId)
    if (r.status === 'created') created++
    else if (r.status === 'failed') { failed++; problems.push(`${t.studentName}: ${r.reason}`) }
    else skipped++
  }
  return NextResponse.json({ created, skipped, failed, problems: problems.slice(0, 10) })
}