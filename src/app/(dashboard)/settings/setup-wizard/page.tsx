'use client'
// FILE: src/app/(dashboard)/settings/setup-wizard/page.tsx
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { AlertTriangle, AlertCircle, Info, CheckCircle2 } from 'lucide-react'

type Row = Record<string, any>
interface Gap { severity: 'blocking' | 'warning' | 'info'; code: string; message: string; action_href?: string }
interface Stage {
  key: string; title: string; required: boolean; why: string; how: string
  links: { href: string; label: string }[]; counts?: { key: string; label: string }[]; pg?: boolean
}

const CATEGORIES: Record<string, { label: string; hint: string }> = {
  university: { label: 'University', hint: 'Faculties, departments, undergraduate and postgraduate programmes.' },
  polytechnic: { label: 'Polytechnic', hint: 'Schools or departments with National Diploma, Higher National Diploma and other approved qualifications.' },
  college_of_education: { label: 'College of education', hint: 'Departments and teaching-related programmes such as NCE and degrees where applicable.' },
  monotechnic: { label: 'Monotechnic', hint: 'A specialised institution with a focused set of departments and programmes.' },
  institute: { label: 'Institute', hint: 'Departments or programmes directly under the institution.' },
  other: { label: 'Other approved institution', hint: 'Configure the structure and qualifications that apply to you.' },
}
const CALENDARS: Record<string, string> = { semester: 'Two semesters', trimester: 'Trimesters', term: 'Three terms', modular: 'Modular periods', custom: 'Custom calendar' }
const STATUS: Record<string, string> = { not_started: 'Not started', in_progress: 'In progress', complete: 'Complete', deferred: 'Do later', not_applicable: 'Not applicable' }

const STAGES: Stage[] = [
  { key: 'identity', title: 'Institutional identity', required: true,
    why: 'Your name, contacts and branding appear on results, transcripts and communications.',
    how: 'Used on every official document and portal.',
    links: [{ href: '/settings/institution', label: 'Institution profile' }, { href: '/settings/branding', label: 'Branding' }, { href: '/settings/structure', label: 'Registrar, time zone, language' }] },
  { key: 'structure', title: 'Academic structure', required: true,
    why: 'Faculties or schools and their departments form the hierarchy that programmes, staff and approvals hang from.',
    how: 'Result approval, reporting and permissions follow this structure.',
    links: [{ href: '/faculties', label: 'Faculties' }, { href: '/departments', label: 'Departments' }, { href: '/settings/structure', label: 'Hierarchy and heads' }],
    counts: [{ key: 'faculties', label: 'faculties' }, { key: 'departments', label: 'departments' }] },
  { key: 'programmes', title: 'Programmes and qualifications', required: true,
    why: 'Every student is admitted to a programme at a level.',
    how: 'Curricula, matriculation numbers and registration all start from the programme.',
    links: [{ href: '/programmes', label: 'Programmes' }, { href: '/settings/structure', label: 'Qualifications and classification' }],
    counts: [{ key: 'programmes', label: 'programmes' }] },
  { key: 'calendar', title: 'Sessions, semesters and periods', required: true,
    why: 'Sessions and terms control registration windows, deadlines and which results belong to which period.',
    how: 'Closing a session never changes earlier records.',
    links: [{ href: '/settings/academic', label: 'Academic calendar' }, { href: '/settings/academic-periods', label: 'Exam, result and graduation periods' }],
    counts: [{ key: 'academic_sessions', label: 'sessions' }] },
  { key: 'curriculum', title: 'Curriculum and course catalogue', required: true,
    why: 'A curriculum version lists the courses a cohort must take, and which are compulsory or elective.',
    how: 'New students receive the version mapped to their programme and entry session. Continuing students keep theirs.',
    links: [{ href: '/tertiary/catalogue', label: 'Course catalogue' }, { href: '/tertiary/catalogue/import', label: 'Import courses' }, { href: '/courses/import', label: 'Import course offerings' }, { href: '/tertiary/registry-setup', label: 'Curriculum versions' }],
    counts: [{ key: 'approved_versions', label: 'approved versions' }, { key: 'curricula', label: 'curriculum rows' }] },
  { key: 'grading', title: 'Grading and academic regulations', required: true,
    why: 'Grade boundaries, grade points and GPA and CGPA rules decide every published result.',
    how: 'Changes are versioned so past results keep the rules that applied.',
    links: [{ href: '/settings/tertiary-grading', label: 'Grading scale' }, { href: '/settings/grading-simulator', label: 'Grading simulator' }],
    counts: [{ key: 'grading_scale_configs', label: 'grading configurations' }] },
  { key: 'admissions', title: 'Admissions and matriculation numbering', required: true,
    why: 'Intakes and numbering formats keep admission numbers and matriculation numbers separate.',
    how: 'A matriculation number is issued only after enrolment is complete.',
    links: [{ href: '/tertiary/registry-setup', label: 'Registry setup' }, { href: '/tertiary/admissions', label: 'Admissions' }],
    counts: [{ key: 'admission_intakes', label: 'intakes' }, { key: 'matric_number_formats', label: 'matric formats' }] },
  { key: 'students', title: 'Student records', required: false,
    why: 'Import existing students or admit new ones. Duplicates are detected.',
    how: 'You can do this after the academic structure is ready.',
    links: [{ href: '/tertiary/students', label: 'Students' }],
    counts: [{ key: 'tertiary_student_records', label: 'students' }] },
  { key: 'staff', title: 'Staff and roles', required: true,
    why: 'Deans, heads of department, lecturers and registry officers need accounts with the right permissions.',
    how: 'Staff receive invitation codes. Permissions come from roles.',
    links: [{ href: '/settings/staff-invitations', label: 'Staff invitations' }, { href: '/settings/institutional-roles', label: 'Institutional roles' }, { href: '/roles', label: 'Roles' }],
    counts: [{ key: 'staff_role_assignments', label: 'staff assignments' }] },
  { key: 'registration', title: 'Course registration rules', required: false,
    why: 'Deadlines, credit limits and approval rules for student course registration.',
    how: 'Students see compulsory courses and eligible electives.',
    links: [{ href: '/registration/settings', label: 'Registration settings' }] },
  { key: 'approval', title: 'Result approval workflow', required: true,
    why: 'Defines who reviews and approves course results before they are published.',
    how: 'Unapproved results cannot be published, and each stage needs at least one officer holding its permission.',
    links: [{ href: '/settings/result-approval', label: 'Approval workflow' }, { href: '/settings/academic-periods', label: 'Deadlines' }],
    counts: [{ key: 'approval_workflows', label: 'workflows' }] },
  { key: 'research', title: 'Postgraduate research', required: false, pg: true,
    why: 'Research and mixed programmes progress through milestones and supervision, not ordinary semester registration.',
    how: 'Milestones come from templates on each research qualification type.',
    links: [{ href: '/tertiary/research', label: 'Research milestones' }, { href: '/settings/structure', label: 'Qualification types' }] },
  { key: 'portals', title: 'Portals and communication', required: false,
    why: 'See which student and parent portal features your plan includes and how messages are sent and paid for.',
    how: 'Parent access is never switched on automatically, and provider messages are charged to your wallet.',
    links: [{ href: '/settings/portals-communication', label: 'Portals and communication' }, { href: '/settings/notifications', label: 'Notifications' }] },
  { key: 'fees', title: 'Fees and charges', required: false,
    why: 'Set tuition and other charges, payment categories and deadlines, or leave fees to another system.',
    how: 'Uses your existing fee structures, invoices and payments. If you handle fees elsewhere, mark this stage Do later.',
    links: [{ href: '/fees/structures', label: 'Fee structures' }, { href: '/fees', label: 'Fees' }],
    counts: [{ key: 'fee_structures', label: 'fee structures' }] },
  { key: 'billing', title: 'Plan and billing', required: false,
    why: 'Your plan is set automatically from your verified student count. Review it and pay in the billing wizard. Operational features unlock when payment is confirmed.',
    how: 'Prices come from the server, never from this page.',
    links: [{ href: '/settings/billing/wizard', label: 'Billing wizard' }] },
  { key: 'notifications', title: 'Notifications', required: false,
    why: 'Choose which announcements and reminders reach students and staff.',
    how: 'Messaging that carries provider charges uses your wallet balance.',
    links: [{ href: '/settings/notifications', label: 'Notifications' }] },
]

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

  if (!data) return <p className="text-sm text-ink-muted">{msg ? msg.text : 'Loading...'}</p>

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
        <h1 className="page-title mb-1">Institution setup</h1>
        <p className="page-subtitle">Work through the stages in any order. Each one links to the screen where it is configured, and your progress is saved.</p>
        <Link href="/settings/readiness" className="text-sm font-medium underline mt-2 inline-block">View configuration readiness report</Link>
      </div>

      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">Let&apos;s configure your institution</h2>
        <p className="text-sm text-ink-muted">{cat.hint}</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="text-xs font-medium text-ink-muted">Institution category
            <select className={field} disabled={!isAdmin} value={prof.category} onChange={(e) => setProf({ ...prof, category: e.target.value })}>
              {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-ink-muted">Academic calendar
            <select className={field} disabled={!isAdmin} value={prof.calendar_type} onChange={(e) => setProf({ ...prof, calendar_type: e.target.value })}>
              {Object.entries(CALENDARS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <div className="flex flex-col gap-1.5 text-sm text-ink">
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!isAdmin} checked={prof.uses_colleges} onChange={(e) => setProf({ ...prof, uses_colleges: e.target.checked })} /> We have colleges</label>
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!isAdmin} checked={prof.uses_schools} onChange={(e) => setProf({ ...prof, uses_schools: e.target.checked })} /> We have schools</label>
            <label className="flex items-center gap-2"><input type="checkbox" disabled={!isAdmin} checked={prof.offers_postgraduate} onChange={(e) => setProf({ ...prof, offers_postgraduate: e.target.checked })} /> We offer postgraduate programmes</label>
          </div>
        </div>
        {isAdmin && <div><button className={btn} disabled={busy} onClick={() => call('save_institution_profile', {
          p_category: prof.category, p_uses_colleges: prof.uses_colleges, p_uses_schools: prof.uses_schools,
          p_offers_postgraduate: prof.offers_postgraduate, p_calendar_type: prof.calendar_type }, 'Institution profile saved.')}>Save profile</button></div>}
      </section>

      <p className="text-sm text-ink">
        <strong>{doneRequired} of {required.length}</strong> required stages marked complete. A stage marked complete with nothing configured behind it is flagged below.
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
                  <h3 className="text-sm font-semibold text-ink">{s.title} <span className="text-xs font-normal text-ink-muted">{s.required ? 'Required' : 'Optional, can be done later'}</span></h3>
                  <p className="text-sm text-ink-muted mt-1">{s.why} {s.how}</p>
                  {s.counts && <p className="text-xs text-ink-muted mt-1">Currently configured: {s.counts.map((c) => `${counts[c.key] ?? 0} ${c.label}`).join(', ')}</p>}
                  {attention && <p className="text-xs text-amber-700 mt-1">Marked complete, but nothing is configured yet.</p>}
                  <div className="flex flex-wrap gap-3 mt-2">
                    {s.links.map((l) => <Link key={l.href} href={l.href} className="text-xs font-medium underline">{l.label}</Link>)}
                  </div>
                </div>
                <span className="text-xs rounded-full bg-surface-100 px-2 py-0.5 text-ink-muted">{STATUS[status]}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <select aria-label={`Status for ${s.title}`} className={field} disabled={!canEdit || busy} value={isAuto ? (override ? status : 'auto') : status}
                  onChange={(e) => call('save_setup_stage', { p_stage_key: s.key, p_status: e.target.value === 'auto' ? 'not_started' : e.target.value, p_notes: null }, 'Stage updated.')}>
                  {isAuto ? (<><option value="auto">Automatic: {STATUS[auto as string]}</option><option value="deferred">{STATUS.deferred}</option><option value="not_applicable">{STATUS.not_applicable}</option></>) : Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                {isAdmin && (
                  <select aria-label={`Assign ${s.title}`} className={field} disabled={busy} value={row.assigned_to ?? ''}
                    onChange={(e) => call('assign_setup_stage', { p_stage_key: s.key, p_user_id: e.target.value || null }, 'Stage assignment saved.')}>
                    <option value="">Not delegated</option>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                )}
                <input aria-label={`Notes for ${s.title}`} className={field} placeholder="Notes (saved when you leave the box)" disabled={!canEdit}
                  value={notes[s.key] ?? ''} onChange={(e) => setNotes({ ...notes, [s.key]: e.target.value })}
                  onBlur={() => { if ((notes[s.key] ?? '') !== (row.draft?.notes ?? '')) call('save_setup_stage', { p_stage_key: s.key, p_status: null, p_notes: notes[s.key] ?? '' }, 'Note saved.') }} />
              </div>
            </li>
          )
        })}
      </ol>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">Needs attention</h2>
        {gaps.length === 0 ? (
          <div className="card p-4 flex items-center gap-3"><CheckCircle2 className="text-green-600" size={18} /><p className="text-sm text-ink">No gaps found.</p></div>
        ) : gaps.map((gap, i) => {
          const Icon = icons[gap.severity]
          return (
            <div key={i} className={`border rounded-lg p-4 flex items-start gap-3 ${colors[gap.severity]}`}>
              <Icon size={16} className="mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="text-sm">{gap.message}</p>
                {gap.action_href && <Link href={gap.action_href} className="text-xs font-medium underline mt-1 inline-block">Fix this</Link>}
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}
