import { createClient as createAdmin } from '@supabase/supabase-js'
import { K12_STAGE_SCHEMAS } from './plan'

type Db = any
export type StageResult = { ok: boolean; stage: string; dryRun: boolean; result?: any; verified?: boolean; error?: string }

function logDb() {
  return createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

async function activeLevels(db: Db): Promise<string[]> {
  const { data } = await db.from('school_levels').select('level_key').eq('is_active', true)
  return ((data ?? []) as any[]).map((r) => String(r.level_key))
}

export async function ensureExpectedPeriods(db: Db, sessionId: string | null | undefined, planned?: number) {
  if (!sessionId) return
  try {
    const { data: s } = await db.from('academic_sessions').select('expected_periods').eq('id', sessionId).maybeSingle()
    if (!s || s.expected_periods != null) return
    const { count } = await db.from('terms').select('id', { count: 'exact', head: true }).eq('session_id', sessionId).or('status.is.null,status.neq.archived')
    const n = Math.max(Number(planned) || 0, count ?? 0)
    if (n >= 1 && n <= 12) await db.rpc('set_session_expected_periods', { p_session_id: sessionId, p_expected: n })
  } catch { /* the administrator can still set it on the academic calendar page */ }
}

async function apply(db: Db, stage: string, p: any, dryRun: boolean): Promise<{ result: any; verified: boolean }> {
  switch (stage) {
    case 'campuses': {
      const { data, error } = await db.rpc('ai_apply_campuses', { p_mode: p.mode, p_campuses: p.campuses, p_policies: p.policies ?? {}, p_transfers: p.transfers ?? null, p_dry_run: dryRun })
      if (error) throw new Error(error.message)
      if (dryRun) return { result: data, verified: true }
      const { data: gate } = await db.rpc('campus_gate_status')
      const { data: rows } = await db.from('campuses').select('name').is('archived_at', null)
      const have = new Set(((rows ?? []) as any[]).map((r) => String(r.name).trim().toLowerCase()))
      return { result: data, verified: gate?.mode === p.mode && gate?.confirmed === true && (p.campuses as any[]).every((c) => have.has(String(c.name).trim().toLowerCase())) }
    }
    case 'levels': {
      const current = await activeLevels(db)
      const merged: string[] = Array.from(new Set<string>([...current, ...p.levels]))
      const added = merged.filter((l) => !current.includes(l))
      if (dryRun || added.length === 0) return { result: { added, kept: current }, verified: true }
      const { error } = await db.rpc('save_school_levels', { p_levels: merged })
      if (error) throw new Error(error.message)
      const after = await activeLevels(db)
      return { result: { added, kept: current }, verified: added.every((l) => after.includes(l)) }
    }
    case 'calendar': {
      const { data, error } = await db.rpc('ai_apply_calendar', {
        p_session_name: p.session_name, p_terms: p.terms, p_set_current: p.set_current, p_dry_run: dryRun,
      })
      if (error) throw new Error(error.message)
      if (dryRun) return { result: data, verified: true }
      await ensureExpectedPeriods(db, data.session_id, p.expected_periods)
      const { data: terms } = await db.from('terms').select('name').eq('session_id', data.session_id)
      const have = new Set(((terms ?? []) as any[]).map((t) => String(t.name).trim().toLowerCase()))
      return { result: data, verified: p.terms.every((t: any) => have.has(String(t.name).trim().toLowerCase())) }
    }
    case 'classes': {
      const { data, error } = await db.rpc('ai_apply_classes', { p_classes: p.classes, p_dry_run: dryRun })
      if (error) throw new Error(error.message)
      if (dryRun) return { result: data, verified: true }
      const { data: rows } = await db.from('groups').select('name, arm').eq('is_active', true)
      const have = new Set(((rows ?? []) as any[]).map((g) => String(g.name).toLowerCase() + '|' + String(g.arm ?? '').toLowerCase()))
      const missing = (p.classes as any[]).some((c) =>
        (c.arms.length ? c.arms : ['']).some((a: string) => !have.has(c.name.trim().toLowerCase() + '|' + a.trim().toLowerCase())))
      return { result: data, verified: !missing }
    }
    case 'assessment': {
      const { data, error } = await db.rpc('ai_apply_assessment_template', { p_name: p.name, p_components: p.components, p_dry_run: dryRun })
      if (error) throw new Error(error.message)
      if (dryRun || !data.created) return { result: data, verified: true }
      const { count } = await db.from('assessment_components').select('id', { count: 'exact', head: true }).eq('template_id', data.template_id)
      return { result: data, verified: (count ?? 0) === p.components.length }
    }
    case 'subjects': {
      let templateId: string | null = null
      if (p.assessment_template_name) {
        const { data: t } = await db.from('assessment_templates').select('id').eq('name', p.assessment_template_name).limit(1).maybeSingle()
        if (!t?.id) throw new Error(`Assessment template "${p.assessment_template_name}" was not found. Run the assessment stage first.`)
        templateId = t.id
      }
      const { data, error } = await db.rpc('ai_apply_subjects', { p_subjects: p.subjects, p_template_id: templateId, p_dry_run: dryRun })
      if (error) throw new Error(error.message)
      return { result: data, verified: (data.unresolved ?? []).length === 0 }
    }
  }
  throw new Error('Unknown stage')
}

export async function runK12Stage(db: Db, userId: string, planId: string, stage: string, payload: unknown, dryRun: boolean): Promise<StageResult> {
  const schema = (K12_STAGE_SCHEMAS as any)[stage]
  if (!schema) return { ok: false, stage, dryRun, error: 'Unknown stage.' }
  const parsed = schema.safeParse(payload)
  if (!parsed.success) {
    return { ok: false, stage, dryRun, error: parsed.error.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`).join('; ') }
  }
  const { data: plan } = await db.from('ai_setup_plans').select('id, status').eq('id', planId).maybeSingle()
  if (!plan) return { ok: false, stage, dryRun, error: 'Plan not found.' }
  if (!dryRun && !['approved', 'applying'].includes(plan.status)) {
    return { ok: false, stage, dryRun, error: 'This plan has not been approved yet.' }
  }

  const log = logDb()
  let execId: string | null = null
  if (!dryRun) {
    const { data } = await log.from('ai_setup_executions').insert({ plan_id: planId, stage_key: stage, status: 'running', started_by: userId }).select('id').single()
    execId = data?.id ?? null
    await db.from('ai_setup_plans').update({ status: 'applying' }).eq('id', planId)
  }
  const finish = async (status: 'succeeded' | 'failed', result: any, error: string | null) => {
    if (execId) await log.from('ai_setup_executions').update({ status, result, error, finished_at: new Date().toISOString() }).eq('id', execId)
  }

  try {
    const out = await apply(db, stage, parsed.data, dryRun)
    if (!dryRun) await finish(out.verified ? 'succeeded' : 'failed', out.result, out.verified ? null : 'Verification found missing or unresolved records.')
    return { ok: true, stage, dryRun, result: out.result, verified: out.verified }
  } catch (e: any) {
    const message = String(e?.message ?? e).slice(0, 400)
    await finish('failed', null, message)
    return { ok: false, stage, dryRun, error: message }
  }
}
