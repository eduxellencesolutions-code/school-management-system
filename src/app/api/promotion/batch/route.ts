import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// POST /api/promotion/batch  { transitionId, rebuild? }
// Builds draft promotion proposals for every class, reusing the existing per-class preview rules.
export async function POST(request: Request) {
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  const { data: row } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  const orgId: string | null = row?.organization_id ?? null
  if (!orgId) return NextResponse.json({ error: 'Promotion is not available for this account' }, { status: 403 })
  const { data: perm } = await supabase.rpc('has_permission', { p_user_id: user.id, p_permission_key: 'promotion.confirm' })
  if (row.role !== 'admin' && !perm) return NextResponse.json({ error: 'You do not have permission to manage promotion' }, { status: 403 })
  const { data: feature } = await supabase.rpc('org_has_feature', { p_org_id: orgId, p_feature_key: 'promotion_wizard' })
  if (!feature) return NextResponse.json({ error: 'Promotion wizard is not available on your current plan' }, { status: 403 })

  let body: { transitionId?: string; rebuild?: boolean } = {}
  try { body = await request.json() } catch {}
  if (!body.transitionId) return NextResponse.json({ error: 'Missing transitionId' }, { status: 400 })

  const admin: any = createAdminClient()
  const { data: t } = await admin.from('academic_transitions')
    .select('id, term_id, session_id, kind, new_session_id').eq('id', body.transitionId).eq('organization_id', orgId).maybeSingle()
  if (!t) return NextResponse.json({ error: 'Term closure not found' }, { status: 404 })
  if (t.kind !== 'session_end') return NextResponse.json({ error: 'Promotion runs at the end of the academic session' }, { status: 400 })
  if (!t.new_session_id) return NextResponse.json({ error: 'Create the new academic session first' }, { status: 400 })

  const { data: existing } = await admin.from('promotion_batches').select('id, status')
    .eq('organization_id', orgId).eq('session_id', t.session_id).in('status', ['draft', 'applied']).maybeSingle()
  if (existing) {
    if (existing.status === 'applied') return NextResponse.json({ error: 'Promotion was already applied for this session' }, { status: 409 })
    if (!body.rebuild) return NextResponse.json({ batchId: existing.id, existing: true })
    await admin.from('promotion_batches').update({ status: 'cancelled' }).eq('id', existing.id)
  }

  const { data: gradRules } = await admin.from('graduation_rules').select('min_average, max_failed_subjects, min_attendance')
    .eq('organization_id', orgId).maybeSingle()

  function evalGraduation(rec: any): { eligible: boolean; reason: string } {
    if (!rec) return { eligible: false, reason: 'No result found for this student in the locked class results' }
    const configured = gradRules && (gradRules.min_average != null || gradRules.max_failed_subjects != null || gradRules.min_attendance != null)
    if (!configured) {
      return rec.recommended === 'promote'
        ? { eligible: true, reason: String(rec.reason ?? '') + ' (no separate graduation requirements are configured)' }
        : { eligible: false, reason: String(rec.reason ?? 'Not recommended') }
    }
    const unmet: string[] = []
    if (gradRules!.min_average != null && !(Number(rec.average) >= Number(gradRules!.min_average))) unmet.push('average below ' + gradRules!.min_average)
    if (gradRules!.max_failed_subjects != null && Number(rec.failedSubjects ?? 0) > Number(gradRules!.max_failed_subjects)) unmet.push('more than ' + gradRules!.max_failed_subjects + ' failed subjects')
    if (gradRules!.min_attendance != null) {
      if (rec.attendanceRate == null) unmet.push('no attendance record')
      else if (Number(rec.attendanceRate) < Number(gradRules!.min_attendance)) unmet.push('attendance below ' + gradRules!.min_attendance + '%')
    }
    return unmet.length
      ? { eligible: false, reason: 'Does not meet the graduation requirements: ' + unmet.join('; ') }
      : { eligible: true, reason: 'Meets the school graduation requirements' }
  }

  const { data: classes } = await admin.from('groups').select('id, name, arm, next_group_id, is_terminal')
    .eq('organization_id', orgId).eq('type', 'class').or('is_active.is.null,is_active.eq.true')
  const classList: any[] = classes ?? []

  const learners: any[] = []
  for (let from = 0; ; from += 1000) {
    const { data: page } = await admin.from('learners').select('id, group_id')
      .eq('organization_id', orgId).eq('is_active', true).in('group_id', classList.map((c) => c.id)).range(from, from + 999)
    learners.push(...(page ?? []))
    if (!page || page.length < 1000) break
  }

  const { data: batch, error: batchErr } = await admin.from('promotion_batches').insert({
    organization_id: orgId, transition_id: t.id, session_id: t.session_id, new_session_id: t.new_session_id,
    term_id: t.term_id, status: 'cancelled', created_by: user.id,
  }).select('id').single()
  if (batchErr || !batch) return NextResponse.json({ error: batchErr?.message ?? 'Could not start the batch' }, { status: 500 })

  const origin = new URL(request.url).origin
  const cookie = request.headers.get('cookie') ?? ''
  const blocked: { id: string; name: string; reason: string }[] = []
  const items: any[] = []

  try {
    for (const c of classList) {
      const kids = learners.filter((l) => l.group_id === c.id)
      if (kids.length === 0) continue
      const { data: report } = await admin.from('reports').select('id')
        .eq('group_id', c.id).eq('session_id', t.session_id).eq('term_id', t.term_id)
        .eq('type', 'broadsheet').eq('locked', true).eq('deleted', false)
        .order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (!report) { blocked.push({ id: c.id, name: c.name, reason: 'Results are not locked' }); continue }

      const res = await fetch(`${origin}/api/promotion/preview?fromGroupId=${c.id}&sessionId=${t.session_id}&termId=${t.term_id}`, { headers: { cookie } })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { blocked.push({ id: c.id, name: c.name, reason: json?.error ?? 'Could not read results' }); continue }
      const recs = new Map<string, any>((json.recommendations ?? []).map((r: any) => [r.learnerId, r]))

      for (const k of kids) {
        const rec = recs.get(k.id)
        let recommended: string = rec?.recommended ?? 'insufficient_data'
        let reason: string = rec?.reason ?? 'No result found for this student in the locked class results'
        let decision: string | null = null
        let toGroup: string | null = null
        if (c.is_terminal) {
          const g = evalGraduation(rec)
          reason = g.reason
          if (g.eligible) { recommended = 'promote'; decision = 'graduated' }
          else { recommended = recommended === 'repeat' ? 'repeat' : 'insufficient_data' }
        } else if (recommended === 'promote') {
          if (c.next_group_id) { decision = 'promoted'; toGroup = c.next_group_id }
        } else if (recommended === 'repeat') {
          decision = 'repeated'
        }
        items.push({
          batch_id: batch.id, learner_id: k.id, from_group_id: c.id, report_id: report.id,
          average: rec?.average ?? null, recommended, recommended_reason: reason,
          decision, to_group_id: toGroup,
        })
      }
    }

    for (let i = 0; i < items.length; i += 500) {
      const { error } = await admin.from('promotion_batch_items').insert(items.slice(i, i + 500))
      if (error) throw new Error(error.message)
    }
    const { error: finishErr } = await admin.from('promotion_batches').update({
      status: 'draft', summary: { blocked_classes: blocked, students: items.length },
    }).eq('id', batch.id)
    if (finishErr) throw new Error(finishErr.message)
  } catch (e: any) {
    await admin.from('promotion_batches').delete().eq('id', batch.id)
    return NextResponse.json({ error: e?.message ?? 'Could not build the proposals' }, { status: 500 })
  }

  return NextResponse.json({ batchId: batch.id, students: items.length, blocked })
}