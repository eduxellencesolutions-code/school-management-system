'use client'
// FILE: src/app/(dashboard)/settings/setup-wizard/page.tsx
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { AlertTriangle, AlertCircle, Info, CheckCircle2 } from 'lucide-react'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>
interface Gap { severity: 'blocking' | 'warning' | 'info'; code: string; message: string; action_href?: string }
interface Stage {
  key: string; title: string; required: boolean; why: string; how: string
  links: { href: string; label: string }[]; counts?: { key: string; label: string }[]; pg?: boolean
}

const buildCATEGORIES = (tx: (key: any) => string): Record<string, { label: string; hint: string }> => ({
  university: { label: tx('university'), hint: tx('facultiesDepartmentsUndergraduateAndPostgraduate') },
  polytechnic: { label: tx('polytechnic'), hint: tx('schoolsOrDepartmentsWithNational') },
  college_of_education: { label: tx('collegeOfEducation'), hint: tx('departmentsAndTeachingRelatedProgrammes') },
  monotechnic: { label: tx('monotechnic'), hint: 'A specialised institution with a focused set of departments and programmes.' },
  institute: { label: tx('institute'), hint: tx('departmentsOrProgrammesDirectlyUnder') },
  other: { label: tx('otherApprovedInstitution'), hint: tx('configureTheStructureAndQualifications') },
})
const buildCALENDARS = (tx: (key: any) => string): Record<string, string> => ({ semester: tx('twoSemesters'), trimester: tx('trimesters'), term: tx('threeTerms'), modular: tx('modularPeriods'), custom: tx('customCalendar') })
const buildSTATUS = (tx: (key: any) => string): Record<string, string> => ({ not_started: tx('notStarted'), in_progress: tx('inProgress'), complete: tx('complete'), deferred: tx('doLater'), not_applicable: tx('notApplicable') })

const buildSTAGES = (tx: (key: any) => string): Stage[] => ([
  { key: 'identity', title: tx('institutionalIdentity'), required: true,
    why: tx('yourNameContactsAndBranding'),
    how: tx('usedOnEveryOfficialDocument'),
    links: [{ href: '/settings/institution', label: tx('institutionProfile') }, { href: '/settings/branding', label: tx('branding') }, { href: '/settings/structure', label: tx('registrarTimeZoneLanguage') }] },
  { key: 'structure', title: tx('academicStructure'), required: true,
    why: tx('facultiesOrSchoolsAndTheir'),
    how: tx('resultApprovalReportingAndPermissions'),
    links: [{ href: '/faculties', label: tx('faculties') }, { href: '/departments', label: tx('departments') }, { href: '/settings/structure', label: tx('hierarchyAndHeads') }],
    counts: [{ key: 'faculties', label: 'faculties' }, { key: 'departments', label: 'departments' }] },
  { key: 'programmes', title: tx('programmesAndQualifications'), required: true,
    why: tx('everyStudentIsAdmittedTo'),
    how: tx('curriculaMatriculationNumbersAndRegistration'),
    links: [{ href: '/programmes', label: tx('programmes') }, { href: '/settings/structure', label: tx('qualificationsAndClassification') }],
    counts: [{ key: 'programmes', label: 'programmes' }] },
  { key: 'calendar', title: tx('sessionsSemestersAndPeriods'), required: true,
    why: tx('sessionsAndTermsControlRegistration'),
    how: tx('closingASessionNeverChanges'),
    links: [{ href: '/settings/academic', label: tx('academicCalendar') }, { href: '/settings/academic-periods', label: tx('examResultAndGraduationPeriods') }],
    counts: [{ key: 'academic_sessions', label: 'sessions' }] },
  { key: 'curriculum', title: tx('curriculumAndCourseCatalogue'), required: true,
    why: 'A curriculum version lists the courses a cohort must take, and which are compulsory or elective.',
    how: tx('newStudentsReceiveTheVersion'),
    links: [{ href: '/tertiary/catalogue', label: tx('courseCatalogue') }, { href: '/tertiary/catalogue/import', label: tx('importCourses') }, { href: '/courses/import', label: tx('importCourseOfferings') }, { href: '/tertiary/registry-setup', label: tx('curriculumVersions') }],
    counts: [{ key: 'approved_versions', label: 'approved versions' }, { key: 'curricula', label: 'curriculum rows' }] },
  { key: 'grading', title: tx('gradingAndAcademicRegulations'), required: true,
    why: tx('gradeBoundariesGradePointsAnd'),
    how: tx('changesAreVersionedSoPast'),
    links: [{ href: '/settings/tertiary-grading', label: tx('gradingScale') }, { href: '/settings/grading-simulator', label: tx('gradingSimulator') }],
    counts: [{ key: 'grading_scale_configs', label: 'grading configurations' }] },
  { key: 'admissions', title: tx('admissionsAndMatriculationNumbering'), required: true,
    why: tx('intakesAndNumberingFormatsKeep'),
    how: 'A matriculation number is issued only after enrolment is complete.',
    links: [{ href: '/tertiary/registry-setup', label: tx('registrySetup') }, { href: '/tertiary/admissions', label: tx('admissions') }],
    counts: [{ key: 'admission_intakes', label: 'intakes' }, { key: 'matric_number_formats', label: 'matric formats' }] },
  { key: 'students', title: tx('studentRecords'), required: false,
    why: tx('importExistingStudentsOrAdmit'),
    how: tx('youCanDoThisAfter'),
    links: [{ href: '/tertiary/students', label: tx('students') }],
    counts: [{ key: 'tertiary_student_records', label: 'students' }] },
  { key: 'staff', title: tx('staffAndRoles'), required: true,
    why: tx('deansHeadsOfDepartmentLecturers'),
    how: tx('staffReceiveInvitationCodesPermissions'),
    links: [{ href: '/settings/staff-invitations', label: tx('staffInvitations') }, { href: '/settings/institutional-roles', label: tx('institutionalRoles') }, { href: '/roles', label: tx('roles') }],
    counts: [{ key: 'staff_role_assignments', label: 'staff assignments' }] },
  { key: 'registration', title: tx('courseRegistrationRules'), required: false,
    why: tx('deadlinesCreditLimitsAndApproval'),
    how: tx('studentsSeeCompulsoryCoursesAnd'),
    links: [{ href: '/registration/settings', label: tx('registrationSettings') }] },
  { key: 'approval', title: tx('resultApprovalWorkflow'), required: true,
    why: tx('definesWhoReviewsAndApproves'),
    how: tx('unapprovedResultsCannotBePublished'),
    links: [{ href: '/settings/result-approval', label: tx('approvalWorkflow') }, { href: '/settings/academic-periods', label: tx('deadlines') }],
    counts: [{ key: 'approval_workflows', label: 'workflows' }] },
  { key: 'research', title: tx('postgraduateResearch'), required: false, pg: true,
    why: tx('researchAndMixedProgrammesProgress'),
    how: tx('milestonesComeFromTemplatesOn'),
    links: [{ href: '/tertiary/research', label: tx('researchMilestones') }, { href: '/settings/structure', label: tx('qualificationTypes') }] },
  { key: 'portals', title: tx('portalsAndCommunication'), required: false,
    why: tx('seeWhichStudentAndParent'),
    how: tx('parentAccessIsNeverSwitched'),
    links: [{ href: '/settings/portals-communication', label: tx('portalsAndCommunication') }, { href: '/settings/notifications', label: tx('notifications') }] },
  { key: 'fees', title: tx('feesAndCharges'), required: false,
    why: tx('setTuitionAndOtherCharges'),
    how: tx('usesYourExistingFeeStructures'),
    links: [{ href: '/fees/structures', label: tx('feeStructures') }, { href: '/fees', label: tx('fees') }],
    counts: [{ key: 'fee_structures', label: 'fee structures' }] },
  { key: 'billing', title: tx('planAndBilling'), required: false,
    why: tx('yourPlanIsSetAutomatically'),
    how: tx('pricesComeFromTheServer'),
    links: [{ href: '/settings/billing/wizard', label: tx('billingWizard') }] },
  { key: 'notifications', title: tx('notifications'), required: false,
    why: tx('chooseWhichAnnouncementsAndReminders'),
    how: tx('messagingThatCarriesProviderCharges'),
    links: [{ href: '/settings/notifications', label: tx('notifications') }] },
])

function autoStatus(s: Stage, counts: Row): string | null {
  if (s.key === 'identity') { const m = Number(counts.identity_missing ?? 4); return m === 0 ? 'complete' : m < 4 ? 'in_progress' : 'not_started' }
  if (s.key === 'billing') return Number(counts.plan_paid ?? 0) > 0 ? 'complete' : Number(counts.plan_set ?? 0) > 0 ? 'in_progress' : 'not_started'
  if (s.counts && s.counts.length > 0) {
    const v = s.counts.map((c) => Number(counts[c.key] ?? 0))
    return v.every((x) => x > 0) ? 'complete' : v.some((x) => x > 0) ? 'in_progress' : 'not_started'
  }
  return null
}

const field = 'w-full border border-surface-200 rounded px-2.5 py-1.5 text-sm bg-white'
const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'

export default function SetupWizardPage() {
  const tx = useTx('auto.dashboardSettingsSetupWizardPage')
  const CATEGORIES = buildCATEGORIES(tx)
  const CALENDARS = buildCALENDARS(tx)
  const STATUS = buildSTATUS(tx)
  const STAGES = buildSTAGES(tx)
  const [supabase] = useState(() => createClient())
  const [data, setData] = useState<Row | null>(null)
  const [gaps, setGaps] = useState<Gap[]>([])
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [prof, setProf] = useState({ category: 'university', uses_colleges: false, uses_schools: false, offers_postgraduate: false, calendar_type: 'semester' })
  const [notes, setNotes] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    const { data: d, error } = await supabase.rpc('get_institution_setup')
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setData(d as Row)
    if (d?.profile) setProf({
      category: d.profile.category, uses_colleges: d.profile.uses_colleges, uses_schools: d.profile.uses_schools,
      offers_postgraduate: d.profile.offers_postgraduate, calendar_type: d.profile.calendar_type,
    })
    const n: Record<string, string> = {}
    for (const s of d?.stages ?? []) n[s.stage_key] = s.draft?.notes ?? ''
    setNotes(n)
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: p } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
      if (p?.organization_id) {
        const { data: g } = await supabase.rpc('get_tertiary_setup_gaps', { p_org_id: p.organization_id })
        setGaps(g?.gaps ?? [])
      }
    }
  }, [supabase])

  useEffect(() => { load() }, [load])

  async function call(fn: string, args: Row, ok: string) {
    setBusy(true); setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setMsg({ ok: true, text: ok })
    await load()
  }

  if (!data) return <p className="text-sm text-ink-muted">{msg ? msg.text : tx('loading')}</p>

  const isAdmin: boolean = data.is_admin
  const counts: Row = data.counts ?? {}
  const people: Row[] = data.people ?? []
  const stageRow = (k: string): Row => (data.stages ?? []).find((s: Row) => s.stage_key === k) ?? {}
  const visible = STAGES.filter((s) => !s.pg || data.profile?.offers_postgraduate)
  const required = visible.filter((s) => s.required)
  const doneRequired = required.filter((s) => { const st = stageRow(s.key).status; const a = autoStatus(s, counts); const eff = (st === 'deferred' || st === 'not_applicable' || a === null) ? st : a; return ['complete', 'not_applicable'].includes(eff) }).length
  const cat = CATEGORIES[prof.category] ?? CATEGORIES.university
  const icons = { blocking: AlertCircle, warning: AlertTriangle, info: Info }
  const colors = { blocking: 'bg-red-50 border-red-200 text-red-700', warning: 'bg-amber-50 border-amber-200 text-amber-700', info: 'bg-blue-50 border-blue-200 text-blue-700' }

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">{tx('institutionSetup')}</h1>
        <p className="page-subtitle">{tx('workThroughTheStagesIn')}</p>
        <Link href="/settings/readiness" className="text-sm font-medium underline mt-2 inline-block">{tx('viewConfigurationReadinessReport')}</Link>
      </div>

      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">{tx('letSConfigureYourInstitution')}</h2>
        <p className="text-sm text-ink-muted">{cat.hint}</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="text-xs font-medium text-ink-muted">{tx('institutionCategory')}
            <select className={field} disabled={!isAdmin} value={prof.category} onChange={(e) => setProf({ ...prof, category: e.target.value })}>
              {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-ink-muted">{tx('academicCalendar')}
            <select className={field} disabled={!isAdmin} value={prof.calendar_type} onChange={(e) => setProf({ ...prof, calendar_type: e.target.value })}>
              {Object.entries(CALENDARS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <div className="flex flex-col gap-1.5 text-sm text-ink">
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!isAdmin} checked={prof.uses_colleges} onChange={(e) => setProf({ ...prof, uses_colleges: e.target.checked })} /> {tx('weHaveColleges')}</label>
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!isAdmin} checked={prof.uses_schools} onChange={(e) => setProf({ ...prof, uses_schools: e.target.checked })} /> {tx('weHaveSchools')}</label>
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!isAdmin} checked={prof.offers_postgraduate} onChange={(e) => setProf({ ...prof, offers_postgraduate: e.target.checked })} /> {tx('weOfferPostgraduateProgrammes')}</label>
          </div>
        </div>
        {isAdmin && <div><button className={btn} disabled={busy} onClick={() => call('save_institution_profile', {
          p_category: prof.category, p_uses_colleges: prof.uses_colleges, p_uses_schools: prof.uses_schools,
          p_offers_postgraduate: prof.offers_postgraduate, p_calendar_type: prof.calendar_type }, 'Institution profile saved.')}>{tx('saveProfile')}</button></div>}
      </section>

      <p className="text-sm text-ink">
        <strong>{doneRequired} {tx('of')} {required.length}</strong> {tx('requiredStagesMarkedCompleteA')}
      </p>

      <ol className="flex flex-col gap-3">
        {visible.map((s, i) => {
          const row = stageRow(s.key)
          const stored: string = row.status ?? 'not_started'
          const auto = autoStatus(s, counts)
          const isAuto = auto !== null
          const override = stored === 'deferred' || stored === 'not_applicable'
          const status: string = isAuto && !override ? (auto as string) : stored
          const canEdit = isAdmin || row.assigned_to === data.me
          const empty = (s.counts ?? []).some((c) => (counts[c.key] ?? 0) === 0)
          const attention = status === 'complete' && empty
          return (
            <li key={s.key} className={`card p-5 flex flex-col gap-3 ${attention ? 'border-amber-300' : ''}`}>
              <div className="flex items-start gap-3">
                <span className="shrink-0 w-7 h-7 rounded-full bg-surface-100 text-ink text-sm font-semibold flex items-center justify-center">{status === 'complete' ? <CheckCircle2 size={16} className="text-green-600" /> : i + 1}</span>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-ink">{s.title} <span className="text-xs font-normal text-ink-muted">{s.required ? tx('required') : tx('optionalCanBeDoneLater')}</span></h3>
                  <p className="text-sm text-ink-muted mt-1">{s.why} {s.how}</p>
                  {s.counts && <p className="text-xs text-ink-muted mt-1">{tx('currentlyConfigured')} {s.counts.map((c) => `${counts[c.key] ?? 0} ${c.label}`).join(', ')}</p>}
                  {attention && <p className="text-xs text-amber-700 mt-1">{tx('markedCompleteButNothingIs')}</p>}
                  <div className="flex flex-wrap gap-3 mt-2">
                    {s.links.map((l) => <Link key={l.href} href={l.href} className="text-xs font-medium underline">{l.label}</Link>)}
                  </div>
                </div>
                <span className="text-xs rounded-full bg-surface-100 px-2 py-0.5 text-ink-muted">{STATUS[status]}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <select aria-label={`Status for ${s.title}`} className={field} disabled={!canEdit || busy} value={isAuto ? (override ? status : 'auto') : status}
                  onChange={(e) => call('save_setup_stage', { p_stage_key: s.key, p_status: e.target.value === 'auto' ? 'not_started' : e.target.value, p_notes: null }, 'Stage updated.')}>
                  {isAuto ? (<><option value="auto">{tx('automatic')} {STATUS[auto as string]}</option><option value="deferred">{STATUS.deferred}</option><option value="not_applicable">{STATUS.not_applicable}</option></>) : Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                {isAdmin && (
                  <select aria-label={`Assign ${s.title}`} className={field} disabled={busy} value={row.assigned_to ?? ''}
                    onChange={(e) => call('assign_setup_stage', { p_stage_key: s.key, p_user_id: e.target.value || null }, 'Stage assignment saved.')}>
                    <option value="">{tx('notDelegated')}</option>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                )}
                <input aria-label={`Notes for ${s.title}`} className={field} placeholder={tx('notesSavedWhenYouLeave')} disabled={!canEdit}
                  value={notes[s.key] ?? ''} onChange={(e) => setNotes({ ...notes, [s.key]: e.target.value })}
                  onBlur={() => { if ((notes[s.key] ?? '') !== (row.draft?.notes ?? '')) call('save_setup_stage', { p_stage_key: s.key, p_status: null, p_notes: notes[s.key] ?? '' }, 'Note saved.') }} />
              </div>
            </li>
          )
        })}
      </ol>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">{tx('needsAttention')}</h2>
        {gaps.length === 0 ? (
          <div className="card p-4 flex items-center gap-3"><CheckCircle2 className="text-green-600" size={18} /><p className="text-sm text-ink">{tx('noGapsFound')}</p></div>
        ) : gaps.map((gap, i) => {
          const Icon = icons[gap.severity]
          return (
            <div key={i} className={`border rounded-lg p-4 flex items-start gap-3 ${colors[gap.severity]}`}>
              <Icon size={16} className="mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="text-sm">{gap.message}</p>
                {gap.action_href && <Link href={gap.action_href} className="text-xs font-medium underline mt-1 inline-block">{tx('fixThis')}</Link>}
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}
