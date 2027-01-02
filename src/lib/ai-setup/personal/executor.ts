import { createClient as createAdmin } from '@supabase/supabase-js'
import { PERSONAL, type PersonalFlow } from './flows'
import type { StageResult } from '@/lib/ai-setup/k12/executor'
import { getUsageCounts } from '@/lib/plans/gating'
import { getPlanConfig } from '@/lib/plans/config'

type Db = any
const same = (a: unknown, b: unknown) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()
const COMPONENTS: Record<string, { name: string; max_score: number; weight: number }[]> = {
  '30_70': [{ name: 'CA', max_score: 30, weight: 30 }, { name: 'Exam', max_score: 70, weight: 70 }],
  '40_60': [{ name: 'CA', max_score: 40, weight: 40 }, { name: 'Exam', max_score: 60, weight: 60 }],
  '100': [{ name: 'Total', max_score: 100, weight: 100 }],
  none: [],
}

function logDb() {
  return createAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function addScale(db: Db, rpc: string, preset: string, dryRun: boolean) {
  const { data: scales } = await db.from('personal_grading_scales').select('id, is_default').is('archived_at', null)
  const hasDefault = ((scales ?? []) as any[]).some((s) => s.is_default)
  if (dryRun) return { result: { preset, will_be_default: !hasDefault, existing_scales: (scales ?? []).length }, verified: true }
  const { error } = await db.rpc(rpc, { p_key: preset, p_make_default: !hasDefault })
  if (error) throw new Error(error.message)
  const { data: after } = await db.from('personal_grading_scales').select('id').is('archived_at', null)
  return { result: { preset }, verified: (after ?? []).length > 0 }
}

async function lecturerApply(db: Db, stage: string, p: any, dryRun: boolean) {
  if (stage === 'scale') return addScale(db, 'personal_add_preset_scale', p.preset, dryRun)
  if (stage === 'calendar') {
    const { data: sess } = await db.from('personal_sessions').select('id, name')
    const session = ((sess ?? []) as any[]).find((s) => same(s.name, p.session_name))
    const { data: have } = session ? await db.from('personal_terms').select('name').eq('session_id', session.id) : { data: [] }
    const missing = (p.terms as any[]).filter((t) => !((have ?? []) as any[]).some((h) => same(h.name, t.name)))
    if (dryRun) return { result: { session_exists: !!session, create: missing.map((t) => t.name), already_there: (p.terms as any[]).length - missing.length }, verified: true }
    for (const t of missing) {
      const { error } = await db.rpc('personal_setup_term', {
        p_session_name: p.session_name, p_expected: p.expected_periods, p_term_name: t.name, p_semester_no: t.semester_no ?? null,
        p_start: t.start_date, p_end: t.end_date, p_scale_id: null,
      })
      if (error) throw new Error(`${t.name}: ${error.message}`)
    }
    const { data: s2 } = await db.from('personal_sessions').select('id, name')
    const sid = ((s2 ?? []) as any[]).find((s) => same(s.name, p.session_name))?.id
    const { data: after } = sid ? await db.from('personal_terms').select('name').eq('session_id', sid) : { data: [] }
    return { result: { created: missing.map((t) => t.name) }, verified: (p.terms as any[]).every((t) => ((after ?? []) as any[]).some((a) => same(a.name, t.name))) }
  }
  if (stage === 'courses') {
    const { data: terms } = await db.from('personal_terms').select('id, name, status').order('created_at', { ascending: false })
    const created: string[] = [], skipped: string[] = [], errors: string[] = []
    for (const c of p.courses as any[]) {
      const matches = ((terms ?? []) as any[]).filter((t) => same(t.name, c.term))
      const open = matches.filter((t) => !['closed', 'archived', 'finalised'].includes(String(t.status ?? '')))
      const pool = open.length ? open : matches
      if (pool.length > 1) { errors.push(`${c.code}: more than one semester is called "${c.term}". Rename one so they differ, then try again.`); continue }
      const term = pool[0]
      if (!term) { errors.push(`${c.code}: semester "${c.term}" was not found`); continue }
      const { data: ex } = await db.from('personal_courses').select('id').eq('term_id', term.id).eq('code', c.code).limit(1)
      if (ex?.length) { skipped.push(c.code); continue }
      if (dryRun) { created.push(c.code); continue }
      const a = await db.rpc('personal_save_course', { p_id: null, p_term_id: term.id, p_code: c.code, p_title: c.title, p_credit_unit: c.credit_unit, p_level: c.level ?? null, p_programme: null, p_scale_id: null })
      if (a.error) { errors.push(`${c.code}: ${a.error.message}`); continue }
      const comps = COMPONENTS[c.pattern] ?? []
      if (comps.length) {
        const b = await db.rpc('personal_set_components', { p_course_id: a.data, p_components: comps })
        if (b.error) { errors.push(`${c.code}: ${b.error.message}`); continue }
      }
      created.push(c.code)
    }
    return { result: { created, skipped, errors }, verified: errors.length === 0 }
  }
  throw new Error('Unknown stage')
}

async function studentApply(db: Db, stage: string, p: any, dryRun: boolean) {
  if (stage === 'scale') return addScale(db, 'personal_student_add_preset_scale', p.preset, dryRun)
  if (stage === 'policy') {
    if (dryRun) return { result: { rule: p.rule }, verified: true }
    const { error } = await db.rpc('personal_student_set_policy', { p_rule: p.rule })
    if (error) throw new Error(error.message)
    return { result: { rule: p.rule }, verified: true }
  }
  if (stage === 'semesters') {
    const { data: have } = await db.from('personal_student_terms').select('id, session_name, name')
    const created: string[] = [], skipped: string[] = [], errors: string[] = []
    for (const s of p.semesters as any[]) {
      const label = `${s.session} ${s.name}`
      if (((have ?? []) as any[]).some((h) => same(h.session_name, s.session) && same(h.name, s.name))) { skipped.push(label); continue }
      if (dryRun) { created.push(label); continue }
      const { error } = await db.rpc('personal_student_save_term', { p_id: null, p_session: s.session, p_name: s.name, p_semester_no: s.semester_no ?? null, p_level: s.level ?? null, p_scale_id: null, p_start: s.start_date, p_end: s.end_date })
      if (error) errors.push(`${label}: ${error.message}`)
      else created.push(label)
    }
    return { result: { created, skipped, errors }, verified: errors.length === 0 }
  }
  if (stage === 'courses') {
    const { data: terms } = await db.from('personal_student_terms').select('id, session_name, name')
    const created: string[] = [], skipped: string[] = [], errors: string[] = []
    for (const c of p.courses as any[]) {
      const term = ((terms ?? []) as any[]).find((t) => same(t.session_name, c.session) && same(t.name, c.semester))
      if (!term) { errors.push(`${c.code}: semester ${c.session} ${c.semester} was not found`); continue }
      const { data: ex } = await db.from('personal_student_courses').select('id').eq('term_id', term.id).ilike('code', c.code.replace(/[%_]/g, '\\$&')).limit(1)
      if (ex?.length) { skipped.push(c.code); continue }
      if (dryRun) { created.push(c.code); continue }
      const mode = c.score != null ? 'score' : c.grade ? 'grade' : 'score'
      const { error } = await db.rpc('personal_student_save_course', { p_id: null, p_term_id: term.id, p_code: c.code, p_title: c.title ?? null, p_credit_unit: c.credit_unit, p_mode: mode, p_score: mode === 'score' ? (c.score ?? null) : null, p_grade: mode === 'grade' ? c.grade : null, p_special: null })
      if (error) {
        if (/already/i.test(error.message)) skipped.push(c.code)
        else errors.push(`${c.code}: ${error.message}`)
      } else created.push(c.code)
    }
    return { result: { created, skipped, errors }, verified: errors.length === 0 }
  }
  throw new Error('Unknown stage')
}

async function soloGate(db: Db, userId: string, kind: 'classes' | 'subjects' | 'academicSessions', adding: number) {
  if (adding <= 0) return
  const { data: u } = await db.from('users').select('subscription_plan').eq('id', userId).maybeSingle()
  const limits = getPlanConfig(u?.subscription_plan ?? 'free').limits as any
  const max = limits[kind === 'classes' ? 'maxClasses' : kind === 'subjects' ? 'maxSubjects' : 'maxAcademicSessions']
  if (max === 'unlimited' || max == null) return
  const have = (await getUsageCounts({ type: 'solo', userId }))[kind]
  if (have + adding > Number(max)) {
    throw new Error(`Your plan allows ${max} ${kind === 'academicSessions' ? 'academic sessions' : kind}. You have ${have} and this plan would add ${adding}. Upgrade your plan or remove some items from the plan.`)
  }
}

async function soloTeacherApply(db: Db, userId: string, stage: string, p: any, dryRun: boolean) {
  if (stage === 'calendar') {
    const args = { p_session_name: p.session_name, p_expected: p.expected_periods, p_terms: p.terms, p_set_current: p.set_current }
    const probe = await db.rpc('ai_apply_solo_calendar', { ...args, p_dry_run: true })
    if (probe.error) throw new Error(probe.error.message)
    if (dryRun) return { result: probe.data, verified: true }
    if (probe.data?.session_created) await soloGate(db, userId, 'academicSessions', 1)
    const { data, error } = await db.rpc('ai_apply_solo_calendar', { ...args, p_dry_run: false })
    if (error) throw new Error(error.message)
    const { data: terms } = await db.from('terms').select('name').eq('session_id', data.session_id)
    return { result: data, verified: (p.terms as any[]).every((t) => ((terms ?? []) as any[]).some((x) => same(x.name, t.name))) }
  }
  if (stage === 'classes') {
    const probe = await db.rpc('ai_apply_solo_classes', { p_classes: p.classes, p_dry_run: true })
    if (probe.error) throw new Error(probe.error.message)
    if (dryRun) return { result: probe.data, verified: true }
    await soloGate(db, userId, 'classes', Number(probe.data?.created_count ?? 0))
    const { data, error } = await db.rpc('ai_apply_solo_classes', { p_classes: p.classes, p_dry_run: false })
    if (error) throw new Error(error.message)
    const { data: rows } = await db.from('groups').select('name, arm').eq('is_active', true).eq('instructor_id', userId).is('organization_id', null)
    const have = new Set(((rows ?? []) as any[]).map((g) => `${String(g.name).toLowerCase()}|${String(g.arm ?? '').toLowerCase()}`))
    const missing = (p.classes as any[]).some((c) => (c.arms.length ? c.arms : ['']).some((a: string) => !have.has(`${c.name.trim().toLowerCase()}|${a.trim().toLowerCase()}`)))
    return { result: data, verified: !missing }
  }
  if (stage === 'assessment') {
    const { data, error } = await db.rpc('ai_apply_solo_assessment_template', { p_name: p.name, p_components: p.components, p_dry_run: dryRun })
    if (error) throw new Error(error.message)
    if (dryRun || !data.created) return { result: data, verified: true }
    const { count } = await db.from('assessment_components').select('id', { count: 'exact', head: true }).eq('template_id', data.template_id)
    return { result: data, verified: (count ?? 0) === p.components.length }
  }
  if (stage === 'subjects') {
    let templateId: string | null = null
    if (p.assessment_template_name) {
      const { data: t } = await db.from('assessment_templates').select('id').eq('name', p.assessment_template_name).eq('created_by', userId).is('organization_id', null).limit(1).maybeSingle()
      if (!t?.id) throw new Error(`Scoring template "${p.assessment_template_name}" was not found. Apply the scoring template step first.`)
      templateId = t.id
    }
    const probe = await db.rpc('ai_apply_solo_subjects', { p_subjects: p.subjects, p_template_id: templateId, p_dry_run: true })
    if (probe.error) throw new Error(probe.error.message)
    if (dryRun) return { result: probe.data, verified: (probe.data.unresolved ?? []).length === 0 }
    await soloGate(db, userId, 'subjects', Number(probe.data?.created_count ?? 0))
    const { data, error } = await db.rpc('ai_apply_solo_subjects', { p_subjects: p.subjects, p_template_id: templateId, p_dry_run: false })
    if (error) throw new Error(error.message)
    return { result: data, verified: (data.unresolved ?? []).length === 0 }
  }
  throw new Error('Unknown stage')
}

export async function runPersonalStage(db: Db, userId: string, planId: string, stage: string, payload: unknown, dryRun: boolean, flow: PersonalFlow): Promise<StageResult> {
  const schema = PERSONAL[flow].schemas[stage]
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
    const out = flow === 'solo_teacher'
      ? await soloTeacherApply(db, userId, stage, parsed.data, dryRun)
      : flow === 'solo_lecturer' ? await lecturerApply(db, stage, parsed.data, dryRun) : await studentApply(db, stage, parsed.data, dryRun)
    if (!dryRun) await finish(out.verified ? 'succeeded' : 'failed', out.result, out.verified ? null : 'Verification found missing or unresolved records.')
    return { ok: true, stage, dryRun, result: out.result, verified: out.verified }
  } catch (e: any) {
    const message = String(e?.message ?? e).slice(0, 400)
    await finish('failed', null, message)
    return { ok: false, stage, dryRun, error: message }
  }
}
