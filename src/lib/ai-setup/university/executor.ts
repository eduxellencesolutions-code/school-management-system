import { createClient as createAdmin } from '@supabase/supabase-js'
import { UNI_STAGE_SCHEMAS } from './plan'
import { ensureExpectedPeriods, type StageResult } from '@/lib/ai-setup/k12/executor'

type Db = any

function logDb() {
  return createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function call(db: Db, stage: string, p: any, dryRun: boolean) {
  if (stage === 'campuses') return db.rpc('ai_apply_campuses', { p_mode: p.mode, p_campuses: p.campuses, p_policies: p.policies ?? {}, p_transfers: p.transfers ?? null, p_dry_run: dryRun })
  if (stage === 'structure') return db.rpc('ai_apply_structure', { p_faculties: p.faculties, p_departments: p.departments, p_programmes: p.programmes, p_dry_run: dryRun })
  if (stage === 'calendar') return db.rpc('ai_apply_uni_calendar', { p_session_name: p.session_name, p_terms: p.terms, p_set_current: p.set_current, p_dry_run: dryRun })
  if (stage === 'cohorts') return db.rpc('ai_apply_cohorts', { p_cohorts: p.cohorts, p_dry_run: dryRun })
  throw new Error('Unknown stage')
}

async function apply(db: Db, stage: string, p: any, dryRun: boolean): Promise<{ result: any; verified: boolean }> {
  const { data, error } = await call(db, stage, p, dryRun)
  if (error) throw new Error(error.message)
  const unresolved = (data?.unresolved ?? []) as any[]
  if (dryRun || unresolved.length) return { result: data, verified: unresolved.length === 0 }
  const check = await call(db, stage, p, true)
  if (check.error) throw new Error(check.error.message)
  const c = check.data ?? {}
  const pending = stage === 'calendar' ? (c.terms_created ?? []).length : (c.created ?? []).length
  const verified = pending === 0 && (c.unresolved ?? []).length === 0
  if (stage === 'calendar' && verified) {
    const { data: s } = await db.from('academic_sessions').select('id').eq('name', String(p.session_name).trim()).limit(1).maybeSingle()
    await ensureExpectedPeriods(db, s?.id, p.expected_periods)
  }
  return { result: data, verified }
}

export async function runUniversityStage(db: Db, userId: string, planId: string, stage: string, payload: unknown, dryRun: boolean): Promise<StageResult> {
  const schema = (UNI_STAGE_SCHEMAS as any)[stage]
  if (!schema) return { ok: false, stage, dryRun, error: 'Unknown stage.' }
  const parsed = schema.safeParse(payload)
  if (!parsed.success) return { ok: false, stage, dryRun, error: parsed.error.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`).join('; ') }

  const { data: plan } = await db.from('ai_setup_plans').select('id, status').eq('id', planId).maybeSingle()
  if (!plan) return { ok: false, stage, dryRun, error: 'Plan not found.' }
  if (!dryRun && !['approved', 'applying'].includes(plan.status)) return { ok: false, stage, dryRun, error: 'This plan has not been approved yet.' }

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
