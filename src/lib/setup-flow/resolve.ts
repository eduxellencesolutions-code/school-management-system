import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations } from 'next-intl/server'

export type FlowStep = {
  key: string
  title: string
  why: string
  route: string
  routes: string[]
  required: boolean
  skippable: boolean
  done: boolean
  skipped: boolean
  detail: string | null
  group: 'essential' | 'optional' | 'feature'
  skippedLabel: string | null
  collection: boolean
  area: string
}

export type FlowState = {
  applicable: boolean
  flow: string | null
  label: string
  steps: FlowStep[]
  next: FlowStep | null
  position: number
  total: number
  doneCount: number
  percent: number
  essentialsDone: boolean
  complete: boolean
  home: string
  areas: { key: string; label: string; done: number; total: number; percent: number }[]
}

type Def = {
  key: string
  title: string
  why: string
  route: string
  routes?: string[]
  required?: boolean
  skippable?: boolean
  done: boolean
  locked?: boolean
  detail?: string | null
  group?: 'essential' | 'optional' | 'feature'
  skippedLabel?: string
  collection?: boolean
}

const NONE: FlowState = {
  applicable: false, flow: null, label: '', steps: [], next: null, position: 0, total: 0,
  doneCount: 0, percent: 0, essentialsDone: true, complete: true, home: '/dashboard', areas: [],
}

const AREAS: { key: string; label: string }[] = [
  { key: 'core', label: 'Core academic readiness' },
  { key: 'admin', label: 'Institutional administration' },
  { key: 'access', label: 'Staff and access' },
  { key: 'comms', label: 'Communication' },
  { key: 'brand', label: 'Website and branding' },
  { key: 'optional', label: 'Optional features' },
]

const AREA_OF: Record<string, string> = {
  academic_term: 'core', school_levels: 'core', classes: 'core', subjects: 'core', templates: 'core', grading: 'core',
  results_entered: 'core', results_locked_or_published: 'core', calendar: 'core', structure: 'core',
  programmes: 'core', curriculum: 'core',
  institution_type: 'admin', profile: 'admin', identity: 'admin', admissions: 'admin', approval: 'admin', students: 'admin',
  staff: 'access', roles: 'access', staff_directory: 'access',
  parent_access: 'comms', wallet: 'comms',
  domain: 'brand', branding: 'brand', website: 'brand',
  attendance: 'optional', homework: 'optional', fees: 'optional', addons: 'optional', promotion_rules: 'optional',
}

function build(flow: string, label: string, home: string, defs: Def[], skips: Set<string>): FlowState {
  const all: FlowStep[] = defs.map((d) => {
    const required = d.required !== false
    return {
      key: d.key, title: d.title, why: d.why, route: d.route, routes: d.routes ?? [d.route],
      required, skippable: !required || d.skippable === true,
      done: d.done, skipped: !d.done && (!required || d.skippable === true) && skips.has(d.key),
      detail: d.done ? null : (d.detail ?? null),
      group: d.group ?? (required ? 'essential' : 'optional'),
      skippedLabel: d.skippedLabel ?? null,
      collection: d.collection === true,
      area: AREA_OF[d.key] ?? 'core',
    }
  })
  const live = all.filter((_, i) => defs[i].locked !== true)
  const pending = live.filter((s) => !s.done && !s.skipped)
  const next = pending.find((s) => s.required) ?? pending[0] ?? null
  const doneCount = live.filter((s) => s.done).length
  const essentialsDone = live.filter((s) => s.required).every((s) => s.done || s.skipped)
  const dismissed = skips.has('__dismissed__') && essentialsDone
  const areas = AREAS.map((a) => {
    const items = live.filter((s) => s.area === a.key)
    const done = items.filter((s) => s.done).length
    return { key: a.key, label: a.label, done, total: items.length, percent: items.length ? Math.round((done * 100) / items.length) : 0 }
  }).filter((a) => a.total > 0)
  return {
    applicable: !dismissed, flow, label, steps: live, next,
    position: next ? live.indexOf(next) + 1 : live.length, total: live.length, doneCount,
    percent: live.length ? Math.round((doneCount * 100) / live.length) : 100,
    essentialsDone, complete: next === null, home, areas,
  }
}

async function readSkips(supabase: any, flow: string): Promise<Set<string>> {
  const { data, error } = await supabase.from('setup_flow_skips').select('step_key').eq('flow', flow)
  if (error || !data) return new Set<string>()
  return new Set<string>((data as any[]).map((r) => String(r.step_key)))
}

async function countOf(q: any): Promise<number> {
  const { count } = await q
  return count ?? 0
}

async function termState(supabase: any, termId: string | null | undefined) {
  if (!termId) return { has: false, hasEnd: false, hasStart: false }
  const { data } = await supabase.from('terms').select('id, start_date, end_date').eq('id', termId).maybeSingle()
  return { has: !!data?.id, hasEnd: !!data?.end_date, hasStart: !!data?.start_date }
}

function calendarHelp(has: boolean, hasEnd: boolean, hasStart = true) {
  if (has && (!hasEnd || !hasStart)) return { route: '/term-overview', detail: 'Add the start and end dates of your current term so the countdown can start.' }
  return { route: '/settings/academic', detail: 'Create a session and a term with start and end dates, then press "Set current term".' }
}

async function ownerSteps(supabase: any, orgId: string, flow: 'k12' | 'university', isOwner: boolean): Promise<Def[]> {
  const uni = flow === 'university'
  const [domains, site, funded, addons, marks, staffDir, org] = await Promise.all([
    countOf(supabase.from('organization_domains').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).not('activated_at', 'is', null).is('deactivated_at', null)),
    supabase.from('school_sites').select('is_published').eq('organization_id', orgId).maybeSingle(),
    countOf(supabase.from('wallets').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).gt('balance', 0)),
    countOf(supabase.from('organization_addons').select('id', { count: 'exact', head: true }).eq('organization_id', orgId)),
    readSkips(supabase, 'org'),
    countOf(supabase.from('school_staff_profiles').select('*', { count: 'exact', head: true })),
    supabase.from('organizations').select('logo_url, colors').eq('id', orgId).maybeSingle(),
  ])
  const o = org.data ?? {}
  const defs: Def[] = []
  if (isOwner) {
    defs.push({ key: 'domain', title: 'Get your free Eduxellence web address', why: 'Your institution gets its own address, such as yourname.eduxellence.org, for its portal and website.', route: '/settings/domains', routes: ['/settings/domains'], done: domains > 0, detail: 'Add your free Eduxellence address and activate it.' })
    defs.push({ key: 'roles', title: 'Review roles and permissions', why: 'Roles decide who can see and change fees, results, students and settings. Check the recommended roles before you invite staff.', route: uni ? '/settings/institutional-roles' : '/roles', routes: ['/roles', '/settings/institutional-roles'], skippable: true, done: marks.has('roles_reviewed'), detail: 'Review the roles, then press Mark as reviewed.' })
  }
  defs.push({ key: 'branding', title: 'Set your branding', why: 'Your logo and colours appear on documents, the portal and the website.', route: '/settings/branding', routes: ['/settings/branding'], required: uni, skippable: true, group: uni ? 'essential' : 'optional', done: !!o.logo_url && !!o.colors?.primary, detail: 'Add your logo and choose your colours.' })
  defs.push({ key: 'website', title: 'Set up your website', why: 'A simple public website with your information, admissions details and contacts. It is only published when you approve it.', route: '/settings/website', routes: ['/settings/website'], required: uni, skippable: true, group: uni ? 'essential' : 'optional', done: !!site.data?.is_published, detail: 'Complete the draft and publish it.' })
  if (!uni) defs.push({ key: 'staff_directory', title: 'Build your staff directory', why: 'A public list of your staff. Directory records are separate from login accounts.', route: '/settings/staff-directory', routes: ['/settings/staff-directory'], required: false, group: 'optional', done: staffDir > 0 })
  defs.push({ key: 'addons', title: 'Review add-ons', why: 'See the optional extras available for your plan. Nothing is activated or charged unless you choose it.', route: '/settings/billing/addons', routes: ['/settings/billing/addons'], required: false, group: 'feature', done: addons > 0 || marks.has('addons_reviewed') })
  defs.push({ key: 'wallet', title: 'Review the communication wallet', why: 'Fund the wallet if you want to send SMS or WhatsApp messages. You can skip this.', route: '/settings/wallet', routes: ['/settings/wallet'], required: false, group: 'feature', done: funded > 0 || marks.has('wallet_reviewed') })
  return defs
}

async function k12(supabase: any, orgId: string, role: string): Promise<FlowState> {
  const [dashRes, orgRes, skips, orgMarks, noTpl] = await Promise.all([
    supabase.rpc('get_onboarding_dashboard'),
    supabase.from('organizations').select('current_term_id, type_verification_status').eq('id', orgId).maybeSingle(),
    readSkips(supabase, 'k12'),
    readSkips(supabase, 'org'),
    countOf(supabase.from('subjects').select('id', { count: 'exact', head: true }).eq('is_active', true).is('template_id', null)),
  ])
  const byKey = new Map<string, any>(((dashRes.data?.steps ?? []) as any[]).map((s: any) => [String(s.key), s] as [string, any]))
  const done = (k: string) => byKey.get(k)?.status === 'completed'
  const locked = (k: string) => { const s = byKey.get(k); return !!s && (s.is_locked === true || s.status === 'locked') }
  const ts = await termState(supabase, orgRes.data?.current_term_id)
  const levelCount = await countOf(supabase.from('school_levels').select('level_key', { count: 'exact', head: true }).eq('organization_id', orgId).eq('is_active', true))
  const typeDone = orgRes.data?.type_verification_status === 'verified' || orgMarks.has('institution_type_confirmed')
  const cal = calendarHelp(ts.has, ts.hasEnd, ts.hasStart)
  const promoRules = await countOf(supabase.from('promotion_rules').select('organization_id', { count: 'exact', head: true }).eq('organization_id', orgId))
  const { data: promoFeature } = await supabase.rpc('org_has_feature', { p_org_id: orgId, p_feature_key: 'promotion_wizard' })
  const defs: Def[] = [
    { key: 'institution_type', title: 'Confirm your institution type', why: 'Choose whether you run a school, a higher institution or a training centre. This decides which setup steps and plans apply.', route: '/settings/institution', routes: ['/settings/institution'], skippable: true, done: typeDone, detail: 'Choose your institution type and press save.' },
    { key: 'school_levels', title: 'Choose the levels your school offers', why: 'Pick any mix of Nursery, Primary, JSS and SSS. This decides which classes and options you see. You can skip this and set it up later.', route: '/settings/school-levels', routes: ['/settings/school-levels'], skippable: true, group: 'optional', skippedLabel: 'Pending configuration', done: levelCount > 0, detail: 'Select the levels you offer, or choose Do this later.' },
    { key: 'academic_term', title: 'Set your current term and its end date', why: 'Scores, reports and the term countdown all belong to a term.', route: cal.route, routes: ['/settings/academic', '/term-overview'], done: done('academic_term') && ts.hasEnd && ts.hasStart, detail: cal.detail },
    { key: 'classes', title: 'Create your classes', why: 'Students, subjects and scores are organised by class.', route: levelCount > 0 && !done('classes') ? '/settings/school-levels/classes' : '/classes/new', routes: ['/classes', '/settings/school-levels'], collection: true, done: done('classes'), detail: 'Create at least one class.' },
    { key: 'subjects', title: 'Add your subjects', why: 'Scores are entered subject by subject.', route: '/settings/subjects/new', routes: ['/settings/subjects'], collection: true, done: done('subjects'), detail: 'Add at least one subject.' },
    { key: 'templates', title: 'Choose a scoring template for each subject', why: 'A template sets the CA and exam parts of every mark. Reports cannot be generated for a subject without one.', route: '/settings/subjects', routes: ['/settings/subjects'], done: done('subjects') && noTpl === 0, detail: 'Assign a scoring template to every subject.' },
    { key: 'students', title: 'Add your students', why: 'Add or import the students who will receive results.', route: '/students/new', routes: ['/students'], skippable: true, collection: true, done: done('students'), detail: 'Add at least one student.' },
    { key: 'profile', title: 'Complete your school profile', why: 'Your logo, address, motto and contact details appear on every report card.', route: '/settings/school-profile', routes: ['/settings/school-profile', '/settings/branding'], skippable: true, done: done('profile'), detail: 'Add your logo, address, motto and contact email.' },
    { key: 'grading', title: 'Confirm your grading scale', why: 'The grading scale turns scores into grades on report cards.', route: '/admin', routes: ['/admin'], skippable: true, done: done('grading'), detail: 'Set up your grading scale.' },
    { key: 'promotion_rules', title: 'Set your promotion rules', why: 'Decide when a student is recommended to repeat: minimum average, maximum failed subjects, the mark below which a subject counts as failed, and minimum attendance. Sensible defaults apply if you skip this.', route: '/promotion/rules', routes: ['/promotion/rules'], required: false, group: 'optional', skippedLabel: 'Using default rules', done: promoRules > 0, locked: promoFeature !== true, detail: 'Review the promotion rules and press save.' },
    { key: 'staff', title: 'Invite your teachers', why: 'Teachers need their own accounts to enter scores for their classes.', route: '/settings/teachers/new', routes: ['/settings/teachers', '/roles'], required: false, collection: true, done: done('staff'), locked: locked('staff') },
    { key: 'results_entered', title: 'Enter your first scores', why: 'Scores are what report cards are built from.', route: '/scores', routes: ['/scores'], collection: true, done: done('results_entered'), detail: 'Enter scores for at least one student.' },
    { key: 'results_locked_or_published', title: 'Lock or publish your first reports', why: 'Locking stops further changes and makes results official.', route: '/reports/lock', routes: ['/reports'], required: false, group: 'feature', done: done('results_locked_or_published'), locked: locked('results_locked_or_published') },
    { key: 'parent_access', title: 'Give parents access', why: 'Parents can then see results and school messages.', route: '/parents', routes: ['/parents'], required: false, group: 'feature', done: done('parent_access'), locked: locked('parent_access') },
    { key: 'attendance', title: 'Start taking attendance', why: 'Attendance appears on report cards and in term-end readiness.', route: '/attendance', routes: ['/attendance'], required: false, group: 'feature', done: done('attendance'), locked: locked('attendance') },
    { key: 'homework', title: 'Set your first homework', why: 'Homework keeps students and parents informed.', route: '/homework', routes: ['/homework'], required: false, group: 'feature', done: done('homework'), locked: locked('homework') },
    { key: 'fees', title: 'Set up school fees', why: 'Fee structures let you track what each student owes.', route: '/fees/structures', routes: ['/fees'], required: false, group: 'feature', done: done('fees'), locked: locked('fees') },
  ]
  defs.push(...(await ownerSteps(supabase, orgId, 'k12', role === 'admin')))
  return build('k12', 'School setup', '/dashboard', defs, skips)
}

async function soloTeacher(supabase: any, userId: string, currentTermId: string | null): Promise<FlowState> {
  const [dashRes, skips, ts, noTpl] = await Promise.all([
    supabase.rpc('get_onboarding_dashboard'),
    readSkips(supabase, 'solo_teacher'),
    termState(supabase, currentTermId),
    countOf(supabase.from('subjects').select('id', { count: 'exact', head: true }).eq('is_active', true).eq('instructor_id', userId).is('template_id', null)),
  ])
  const st = dashRes.data?.steps ?? {}
    const subjCount = await countOf(supabase.from('subjects').select('id', { count: 'exact', head: true }).eq('instructor_id', userId))
  const cal = calendarHelp(ts.has, ts.hasEnd, ts.hasStart)
  const defs: Def[] = [
    { key: 'academic_term', title: 'Set your current term', why: 'Scores and reports belong to a term.', route: '/settings/academic', routes: ['/settings/academic'], done: ts.has && ts.hasEnd && ts.hasStart, detail: cal.detail },
    { key: 'classes', title: 'Create your first class', why: 'Students and subjects are organised by class.', route: '/classes/new', routes: ['/classes'], collection: true, done: st.classes === true, detail: 'Create at least one class.' },
    { key: 'subjects', title: 'Add your subjects', why: 'Scores are entered subject by subject.', route: '/settings/subjects/new', routes: ['/settings/subjects'], collection: true, done: subjCount > 0, detail: 'Add at least one subject.' },
    { key: 'templates', title: 'Choose a scoring template for each subject', why: 'A template sets the CA and exam parts of every mark. Reports cannot be generated for a subject without one.', route: '/settings/subjects', routes: ['/settings/subjects'], done: subjCount > 0 && noTpl === 0, detail: 'Assign a scoring template to every subject.' },
    { key: 'students', title: 'Add your students', why: 'Add or import the students you teach.', route: '/students/new', routes: ['/students'], collection: true, done: st.students === true, detail: 'Add at least one student.' },
    { key: 'results_entered', title: 'Enter your first scores', why: 'Scores are what reports are built from.', route: '/scores', routes: ['/scores'], collection: true, done: st.results_entered === true, detail: 'Enter scores for at least one student.' },
    { key: 'reports_generated', title: 'Generate your first report', why: 'See how your reports look before the term ends.', route: '/reports/generate', routes: ['/reports'], required: false, done: st.reports_generated === true },
  ]
  return build('solo_teacher', 'Teaching account setup', '/dashboard', defs, skips)
}

async function university(supabase: any, orgId: string, role: string): Promise<FlowState> {
  const [instRes, orgRes, sessions, invites, skips, orgMarks] = await Promise.all([
    supabase.rpc('get_institution_setup'),
    supabase.from('organizations').select('name, address, logo_url, contact_email, email, current_term_id, type_verification_status').eq('id', orgId).maybeSingle(),
    countOf(supabase.from('academic_sessions').select('id', { count: 'exact', head: true }).eq('organization_id', orgId)),
    countOf(supabase.from('staff_invitations').select('id', { count: 'exact', head: true }).eq('organization_id', orgId)),
    readSkips(supabase, 'university'),
    readSkips(supabase, 'org'),
  ])
  const inst = instRes.data ?? {}
  const c = inst.counts ?? {}
  const o = orgRes.data ?? {}
  const stages = new Map<string, string>(((inst.stages ?? []) as any[]).map((s: any) => [String(s.stage_key), String(s.status)] as [string, string]))
  for (const [k, v] of stages) if (v === 'deferred') skips.add(k)
  const ok = (k: string, cond: boolean) => cond || stages.get(k) === 'complete' || stages.get(k) === 'not_applicable'
  const ts = await termState(supabase, o.current_term_id)
  const typeDone = orgRes.data?.type_verification_status === 'verified' || orgMarks.has('institution_type_confirmed')
  const cal = calendarHelp(ts.has, ts.hasEnd, ts.hasStart)
  const n = (k: string) => Number(c[k] ?? 0)
  const idMissing = [!o.name && 'name', !o.address && 'address', !o.logo_url && 'logo', !(o.contact_email || o.email) && 'contact email'].filter(Boolean)
  const defs: Def[] = [
    { key: 'institution_type', title: 'Confirm your institution type', why: 'Choose whether you run a school, a higher institution or a training centre. This decides which setup steps and plans apply.', route: '/settings/institution', routes: ['/settings/institution'], skippable: true, done: typeDone, detail: 'Choose your institution type and press save.' },
    { key: 'profile', title: 'Choose your institution type and calendar', why: 'This tailors the rest of setup to a university, polytechnic, college or other institution.', route: '/settings/setup-wizard', done: !!inst.profile?.category, detail: 'Pick your institution category and calendar type, then save.' },
    { key: 'identity', title: 'Complete your institution identity', why: 'Your name, address, logo and contact appear on results, transcripts and communications.', route: '/settings/school-profile', routes: ['/settings/school-profile', '/settings/branding', '/settings/institution'], done: ok('identity', idMissing.length === 0), detail: 'Missing: ' + idMissing.join(', ') + '.' },
    { key: 'structure', title: 'Build your academic structure', why: 'Faculties and departments are what programmes, staff and approvals hang from.', route: n('faculties') === 0 ? '/faculties' : '/departments', routes: ['/faculties', '/departments', '/settings/structure'], done: ok('structure', n('faculties') > 0 && n('departments') > 0), detail: n('faculties') === 0 ? 'Add at least one faculty or school.' : 'Add at least one department.' },
    { key: 'programmes', title: 'Add your programmes', why: 'Every student is admitted to a programme at a level.', route: '/programmes', routes: ['/programmes'], collection: true, done: ok('programmes', n('programmes') > 0), detail: 'Add at least one programme.' },
    { key: 'calendar', title: 'Set up your session and current term', why: 'Sessions and terms control registration, deadlines and which results belong to which period.', route: sessions === 0 ? '/settings/academic' : cal.route, routes: ['/settings/academic', '/term-overview', '/settings/academic-periods'], done: ok('calendar', sessions > 0 && ts.hasEnd && ts.hasStart), detail: sessions === 0 ? 'Create a session and a term with start and end dates.' : cal.detail },
    { key: 'curriculum', title: 'Create your curriculum', why: 'A curriculum version lists the courses each cohort must take.', route: '/tertiary/registry-setup', routes: ['/tertiary/registry-setup', '/tertiary/catalogue', '/courses', '/programmes'], done: ok('curriculum', n('approved_versions') > 0), detail: 'Create a curriculum version and approve it.' },
    { key: 'grading', title: 'Set your grading scale', why: 'Grade boundaries and GPA rules decide every published result.', route: '/settings/tertiary-grading', routes: ['/settings/tertiary-grading', '/settings/grading-simulator'], done: ok('grading', n('grading_scale_configs') > 0), detail: 'Create a grading scale.' },
    { key: 'admissions', title: 'Set up admissions and matric numbers', why: 'Intakes and numbering formats keep admission and matriculation numbers separate.', route: '/tertiary/registry-setup', routes: ['/tertiary/registry-setup', '/tertiary/admissions'], done: ok('admissions', n('admission_intakes') > 0 && n('matric_number_formats') > 0), detail: 'Add an admission intake and a matric number format.' },
    { key: 'staff', title: 'Invite your staff', why: 'Deans, heads of department, lecturers and registry officers need accounts with the right permissions.', route: '/settings/staff-invitations', routes: ['/settings/staff-invitations', '/settings/institutional-roles', '/roles'], skippable: true, collection: true, done: ok('staff', n('staff_role_assignments') > 0 || invites > 0), detail: 'Invite at least one staff member.' },
    { key: 'approval', title: 'Set your result approval workflow', why: 'It defines who reviews and approves course results before they are published.', route: '/settings/result-approval', routes: ['/settings/result-approval'], done: ok('approval', n('approval_workflows') > 0), detail: 'Create an approval workflow.' },
    { key: 'students', title: 'Add your students', why: 'Import existing students or admit new ones.', route: '/tertiary/students', routes: ['/tertiary/students'], required: false, collection: true, done: ok('students', n('tertiary_student_records') > 0) },
    { key: 'fees', title: 'Set up fees', why: 'Set tuition and other charges, or leave fees to another system.', route: '/fees/structures', routes: ['/fees'], required: false, done: ok('fees', n('fee_structures') > 0) },
  ]
  defs.push(...(await ownerSteps(supabase, orgId, 'university', role === 'admin')))
  return build('university', 'Institution setup', '/dashboard', defs, skips)
}

async function lecturer(supabase: any, userId: string): Promise<FlowState> {
  const [skips, scales, terms, termsDated, noPeriods, courses, students, scores, reports, prof, firstCourse] = await Promise.all([
    readSkips(supabase, 'solo_lecturer'),
    countOf(supabase.from('personal_grading_scales').select('id', { count: 'exact', head: true }).is('archived_at', null)),
    countOf(supabase.from('personal_terms').select('id', { count: 'exact', head: true })),
    countOf(supabase.from('personal_terms').select('id', { count: 'exact', head: true }).not('start_date', 'is', null).not('end_date', 'is', null)),
    countOf(supabase.from('personal_sessions').select('id', { count: 'exact', head: true }).is('expected_periods', null).or('status.is.null,status.not.in.(closed,archived)')),
    countOf(supabase.from('personal_courses').select('id', { count: 'exact', head: true })),
    countOf(supabase.from('personal_students').select('id', { count: 'exact', head: true })),
    countOf(supabase.from('personal_scores').select('id', { count: 'exact', head: true })),
    countOf(supabase.from('personal_report_runs').select('id', { count: 'exact', head: true })),
    supabase.from('personal_profiles').select('institution_name').eq('user_id', userId).maybeSingle(),
    supabase.from('personal_courses').select('id').order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  const cid: string | null = firstCourse.data?.id ?? null
  const comps = cid ? await countOf(supabase.from('personal_components').select('id', { count: 'exact', head: true }).eq('course_id', cid)) : 0
  const setupRoutes = ['/solo-lecturer/setup']
  const termDone = terms > 0 && termsDated === terms && noPeriods === 0
  const termDetail = terms === 0 ? 'Create a session and a term with start and end dates.'
    : termsDated < terms ? 'Add the start and end dates of every term under Sessions.' : 'Say how many semesters each session has under Sessions.'
  const defs: Def[] = [
    { key: 'scale', title: 'Choose your grading scale', why: 'The scale turns a total mark into a letter and grade points.', route: '/solo-lecturer/setup', routes: [...setupRoutes, '/solo-lecturer/grading'], done: scales > 0, detail: 'Pick a grading scale.' },
    { key: 'term', title: 'Create your session and term', why: 'Courses and reports belong to a term or semester, and its dates drive your reminders.', route: terms === 0 ? '/solo-lecturer/setup' : '/solo-lecturer/sessions', routes: [...setupRoutes, '/solo-lecturer/sessions'], done: termDone, detail: termDetail },
    { key: 'course', title: 'Add your first course', why: 'Students and scores belong to a course.', route: '/solo-lecturer/setup', routes: [...setupRoutes, '/solo-lecturer/courses'], done: courses > 0, detail: 'Add a course.' },
    { key: 'components', title: 'Set how the marks are split', why: 'Scores are entered against components such as CA and exam.', route: cid ? '/solo-lecturer/courses/' + cid : '/solo-lecturer/setup', routes: ['/solo-lecturer/courses', ...setupRoutes], done: comps > 0, detail: 'Add at least one assessment component to the course.' },
    { key: 'students', title: 'Add your students', why: 'Import or add the students in your course.', route: '/solo-lecturer/setup', routes: [...setupRoutes, '/solo-lecturer/students'], collection: true, done: students > 0, detail: 'Add or import your students.' },
    { key: 'scores', title: 'Enter your first scores', why: 'Results and reports are built from scores.', route: cid ? '/solo-lecturer/courses/' + cid + '/scores' : '/solo-lecturer/courses', routes: ['/solo-lecturer/courses'], collection: true, done: scores > 0, detail: 'Enter scores for at least one student.' },
    { key: 'reports', title: 'Generate your first report', why: 'See how your reports look.', route: '/solo-lecturer/reports', routes: ['/solo-lecturer/reports'], required: false, done: reports > 0 },
    { key: 'profile', title: 'Complete your profile', why: 'Your institution and department appear on reports.', route: '/solo-lecturer/settings', routes: ['/solo-lecturer/settings'], required: false, done: !!prof.data?.institution_name },
  ]
  return build('solo_lecturer', 'Lecturer setup', '/solo-lecturer', defs, skips)
}

async function student(supabase: any, userId: string): Promise<FlowState> {
  const [skips, scales, terms, termsDated, courses, plan, firstTerm] = await Promise.all([
    readSkips(supabase, 'student'),
    countOf(supabase.from('personal_grading_scales').select('id', { count: 'exact', head: true }).is('archived_at', null)),
    countOf(supabase.from('personal_student_terms').select('id', { count: 'exact', head: true })),
    countOf(supabase.from('personal_student_terms').select('id', { count: 'exact', head: true }).not('start_date', 'is', null).not('end_date', 'is', null)),
    countOf(supabase.from('personal_student_courses').select('id', { count: 'exact', head: true })),
    countOf(supabase.from('personal_student_plan').select('owner_id', { count: 'exact', head: true })),
    supabase.from('personal_student_terms').select('id').order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  const tid: string | null = firstTerm.data?.id ?? null
  const defs: Def[] = [
    { key: 'scale', title: 'Choose your grading scale', why: 'Your scale turns a score into a grade and points for GPA.', route: '/my-academics/setup', routes: ['/my-academics/setup', '/my-academics/grading'], done: scales > 0, detail: 'Pick a grading scale.' },
    { key: 'term', title: 'Add your first semester with its dates', why: 'Courses and GPA are worked out semester by semester, and the dates drive your reminders.', route: terms === 0 ? '/my-academics/setup' : '/my-academics/semesters', routes: ['/my-academics/setup', '/my-academics/semesters'], done: terms > 0 && termsDated === terms, detail: terms === 0 ? 'Add a semester with start and end dates.' : 'Add the start and end dates of every semester.' },
    { key: 'courses', title: 'Add your courses and grades', why: 'Your GPA and CGPA are calculated from these.', route: tid ? '/my-academics/semesters/' + tid : '/my-academics/setup', routes: ['/my-academics/semesters'], collection: true, done: courses > 0, detail: 'Add at least one course to a semester.' },
    { key: 'plan', title: 'Set your degree plan', why: 'It lets you see how far you are from graduating.', route: '/my-academics/progress', routes: ['/my-academics/progress'], required: false, done: plan > 0 },
  ]
  return build('student', 'Student setup', '/my-academics', defs, skips)
}

async function resolveSetupFlowEnglish(supabase: any): Promise<FlowState> {
  try {
    const { user } = await getAuthenticatedUser(supabase)
    if (!user) return NONE
    const { data: u } = await supabase.from('users').select('role, organization_id, current_term_id').eq('id', user.id).maybeSingle()
    if (!u) return NONE
    const role = String(u.role ?? '')
    if (role === 'solo_lecturer') return await lecturer(supabase, user.id)
    if (role === 'student') return await student(supabase, user.id)
    if (!u.organization_id) return role === 'teacher' ? await soloTeacher(supabase, user.id, u.current_term_id) : NONE
    if (role !== 'admin' && role !== 'school_admin') return NONE
    const { data: org } = await supabase.from('organizations').select('type').eq('id', u.organization_id).maybeSingle()
    const type = String(org?.type ?? '')
    if (type === 'university') return await university(supabase, u.organization_id, role)
    if (type === 'school' || type === '') return await k12(supabase, u.organization_id, role)
    return NONE
  } catch {
    return NONE
  }
}

async function localise(state: FlowState): Promise<FlowState> {
  if (!state.flow || state.steps.length === 0) return state
  try {
    const t: any = await getTranslations('setupFlow')
    const pick = (k: string, fb: string | null): string | null => (fb !== null && t.has(k) ? String(t(k)) : fb)
    const steps = state.steps.map((s) => ({
      ...s,
      title: pick(`${state.flow}.${s.key}.title`, s.title) as string,
      why: pick(`${state.flow}.${s.key}.why`, s.why) as string,
      detail: pick(`${state.flow}.${s.key}.detail`, s.detail),
    }))
    return {
      ...state,
      label: pick(`${state.flow}.label`, state.label) as string,
      steps,
      next: state.next ? (steps.find((s) => s.key === state.next!.key) ?? state.next) : null,
    }
  } catch { return state }
}

export async function resolveSetupFlow(supabase: any): Promise<FlowState> {
  return localise(await resolveSetupFlowEnglish(supabase))
}
