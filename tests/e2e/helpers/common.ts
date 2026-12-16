import fs from 'fs'
import path from 'path'
import { createClient } from '@supabase/supabase-js'
import type { Page } from '@playwright/test'

// Reads .env.local so the tests can use the same Supabase keys as the app.
export function loadEnv() {
  const f = path.resolve('.env.local')
  if (!fs.existsSync(f)) return
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
}
loadEnv()

export const BASE = (process.env.E2E_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')

export function adminDb(): any {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (.env.local)')
  return createClient(url, key, { auth: { persistSession: false } })
}

export function adminCreds() {
  const email = process.env.E2E_ADMIN_EMAIL
  const password = process.env.E2E_ADMIN_PASSWORD
  if (!email || !password) throw new Error('Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to a TEST school administrator account')
  return { email, password }
}

export async function signInAsAdmin(page: Page) {
  const { email, password } = adminCreds()
  await page.goto(`${BASE}/login`)
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/(dashboard|workspaces|admin)/, { timeout: 60_000 })
}

export async function adminOrg(db: any) {
  const { email } = adminCreds()
  const { data, error } = await db.from('users').select('id, organization_id, role').ilike('email', email.trim()).limit(1).maybeSingle()
  if (error || !data?.organization_id) throw new Error(`The E2E admin account (${email}) must belong to a school${error ? `: ${error.message}` : ' (no matching user found)'}`)
  return { orgId: data.organization_id as string, userId: data.id as string, role: data.role as string }
}

function must(res: { data: any; error: any }, what: string): any {
  if (res.error || !res.data) throw new Error(`${what} failed: ${res.error?.message ?? 'no data'}`)
  return res.data
}

export interface Seed {
  tag: string
  orgId: string
  sessionId: string
  t1: { id: string; name: string }
  t2: { id: string; name: string }
  groupId: string
  groupName: string
  subjectId: string
  learnerId: string
  learnerName: string
  contactId: string
  phone: string
  previousTerm: string | null
}

// Creates one school class with a learner, a subject, two terms and a guardian contact. Everything is tagged and removed afterwards.
export async function seedSchool(db: any, orgId: string): Promise<Seed> {
  const tag = `E2E${Date.now().toString(36)}`
  const phone = `0803${Math.floor(1000000 + Math.random() * 8999999)}`

  const { data: org } = await db.from('organizations').select('current_term_id').eq('id', orgId).single()
  const previousTerm: string | null = org?.current_term_id ?? null

  const session = must(await db.from('academic_sessions').insert({
    organization_id: orgId, name: `${tag} session`, start_date: '2026-09-01', end_date: '2027-07-31', status: 'active',
  }).select('id').single(), 'session')
  const t1 = must(await db.from('terms').insert({
    session_id: session.id, organization_id: orgId, name: `${tag} Term 1`, start_date: '2026-09-01', end_date: '2026-12-15', status: 'active', is_active: true,
  }).select('id, name').single(), 'term 1')
  const t2 = must(await db.from('terms').insert({
    session_id: session.id, organization_id: orgId, name: `${tag} Term 2`, start_date: '2027-01-05', end_date: '2027-04-10', status: 'active', is_active: true,
  }).select('id, name').single(), 'term 2')
  const tpl = must(await db.from('assessment_templates').insert({ organization_id: orgId, name: `${tag} template` }).select('id').single(), 'template')
  must(await db.from('assessment_components').insert({ template_id: tpl.id, name: 'Exam', max_score: 100, sequence: 1 }).select('id').single(), 'component')
  const group = must(await db.from('groups').insert({ organization_id: orgId, name: `${tag} Class`, type: 'class' }).select('id, name').single(), 'class')
  const subject = must(await db.from('subjects').insert({
    organization_id: orgId, group_id: group.id, name: `${tag} Maths`, template_id: tpl.id,
  }).select('id').single(), 'subject')
  const learner = must(await db.from('learners').insert({
    organization_id: orgId, group_id: group.id, first_name: 'Ada', last_name: tag, guardian_name: 'Test Parent', guardian_phone: phone,
  }).select('id').single(), 'learner')
  const contact = must(await db.from('contacts').insert({
    organization_id: orgId, contact_type: 'guardian', first_name: 'Test', display_name: 'Test Parent',
    phone_e164: `+234${phone.slice(1)}`, source: 'e2e', tags: [], is_active: true,
  }).select('id').single(), 'contact')

  await db.from('organizations').update({ current_term_id: t1.id }).eq('id', orgId)

  return {
    tag, orgId, sessionId: session.id, t1, t2, groupId: group.id, groupName: group.name, subjectId: subject.id,
    learnerId: learner.id, learnerName: `Ada ${tag}`, contactId: contact.id, phone, previousTerm,
  }
}

export async function cleanupSchool(db: any, s: Seed) {
  const attempt = async (fn: () => PromiseLike<unknown>) => { try { await fn() } catch { /* best effort */ } }
  await attempt(() => db.from('organizations').update({ current_term_id: s.previousTerm }).eq('id', s.orgId))
  await attempt(() => db.from('contacts').delete().eq('id', s.contactId))
  await attempt(() => db.from('learners').delete().eq('id', s.learnerId))
  await attempt(() => db.from('subjects').delete().eq('id', s.subjectId))
  await attempt(() => db.from('groups').delete().eq('id', s.groupId))
  await attempt(() => db.from('terms').delete().in('id', [s.t1.id, s.t2.id]))
  await attempt(() => db.from('academic_sessions').delete().eq('id', s.sessionId))
  await attempt(() => db.from('assessment_templates').delete().eq('organization_id', s.orgId).eq('name', `${s.tag} template`))
}
