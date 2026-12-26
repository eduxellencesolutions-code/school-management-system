'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireOrgUser } from '@/lib/hr/ctx'
import { archiveRpc } from '@/lib/archive/rpc'

type Res = { data: any; error: { message: string } | null }

function safeBack(v: string): string {
  return v.startsWith('/hr') && !v.startsWith('//') ? v : '/hr'
}
function withParam(back: string, k: string, v: string): string {
  const u = new URL(back, 'http://local')
  u.searchParams.delete('ok')
  u.searchParams.delete('err')
  u.searchParams.set(k, v)
  return u.pathname + u.search
}
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const n = (f: FormData, k: string): string | null => { const v = s(f, k); return v === '' ? null : v }
const num = (f: FormData, k: string): number | null => { const v = s(f, k); if (v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null }
const bool = (f: FormData, k: string) => f.get(k) === 'on' || f.get(k) === 'true'
const list = (f: FormData, k: string) => s(f, k).split(/[\n,]/).map(x => x.trim()).filter(Boolean)

async function run(f: FormData, fn: (supabase: unknown) => Promise<Res>, ok = 'Saved.') {
  const back = safeBack(s(f, 'back'))
  const { supabase } = await requireOrgUser()
  const res = await fn(supabase)
  if (res.error) redirect(withParam(back, 'err', res.error.message.slice(0, 200)))
  revalidatePath('/hr', 'layout')
  redirect(withParam(back, 'ok', ok))
}

// ---- Establishment -------------------------------------------------------------------------------------------------
export async function seedStructureAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_seed_example_structure'), 'Example academic ladder added. Edit or deactivate anything you do not need.')
}
export async function seedAppointmentTypesAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_seed_example_appointment_types'), 'Common leadership posts added.')
}
export async function upsertCategoryAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_upsert_category', { p_id: n(f, 'id'), p_name: s(f, 'name'), p_kind: s(f, 'kind') || 'other', p_sort: num(f, 'sort') ?? 0, p_active: s(f, 'active') !== 'false' }))
}
export async function upsertGradeAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_upsert_grade', { p_id: n(f, 'id'), p_category_id: n(f, 'category_id'), p_name: s(f, 'name'), p_kind: s(f, 'kind') || 'grade', p_sequence: num(f, 'sequence') ?? 0, p_steps: num(f, 'steps'), p_active: s(f, 'active') !== 'false' }))
}
export async function upsertDesignationAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_upsert_designation', { p_id: n(f, 'id'), p_name: s(f, 'name'), p_category_id: n(f, 'category_id'), p_active: s(f, 'active') !== 'false' }))
}
export async function upsertUnitAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_upsert_unit', { p_id: n(f, 'id'), p_name: s(f, 'name'), p_kind: s(f, 'kind') || 'other', p_sort: num(f, 'sort') ?? 0, p_active: s(f, 'active') !== 'false' }))
}
export async function upsertRuleAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_upsert_progression_rule', {
    p_from_grade: n(f, 'from_grade'), p_to_grade: n(f, 'to_grade'), p_min_years: num(f, 'min_years') ?? 0,
    p_documents: list(f, 'documents'), p_requirements: list(f, 'requirements'), p_notes: n(f, 'notes'), p_active: s(f, 'active') !== 'false',
  }))
}
export async function setStepsAction(f: FormData) {
  const steps = s(f, 'steps').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [name, key] = l.split('|').map(x => x.trim())
    return { name: name ?? '', permission_key: key ?? '' }
  })
  await run(f, sb => archiveRpc(sb, 'staff_set_approval_steps', { p_steps: steps }), 'Approval steps saved.')
}
export async function upsertAppointmentTypeAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_upsert_appointment_type', { p_id: n(f, 'id'), p_name: s(f, 'name'), p_level: s(f, 'level') || 'institution', p_syncs_to: n(f, 'syncs_to'), p_sort: num(f, 'sort') ?? 0, p_active: s(f, 'active') !== 'false' }))
}

// ---- Staff, career events, promotion --------------------------------------------------------------------------------
export async function saveProfileAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_upsert_profile', { p_user_id: n(f, 'user_id'), p_staff_number: n(f, 'staff_number'), p_category_id: n(f, 'category_id'), p_employment_date: n(f, 'employment_date') }), 'Profile saved.')
}
export async function recordEventAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_record_career_event', {
    p_user_id: n(f, 'user_id'), p_type: s(f, 'type'), p_effective: n(f, 'effective'), p_grade: n(f, 'grade_id'), p_designation: n(f, 'designation_id'),
    p_faculty: n(f, 'faculty_id'), p_department: n(f, 'department_id'), p_unit: n(f, 'unit_id'), p_status: n(f, 'status'), p_approval_date: n(f, 'approval_date'),
    p_authority: n(f, 'authority'), p_document: null, p_reason: n(f, 'reason'), p_notes: n(f, 'notes'),
  }), 'Career record added.')
}
export async function supersedeEventAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_supersede_career_event', {
    p_event_id: n(f, 'event_id'), p_reason: s(f, 'reason'), p_effective: n(f, 'effective'), p_grade: n(f, 'grade_id'), p_designation: n(f, 'designation_id'),
    p_faculty: n(f, 'faculty_id'), p_department: n(f, 'department_id'), p_unit: n(f, 'unit_id'), p_status: n(f, 'status'), p_notes: n(f, 'notes'),
  }), 'Correction recorded. The original record is kept in the history.')
}
export async function openCaseAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_open_promotion_case', { p_user_id: n(f, 'user_id'), p_to_grade: n(f, 'to_grade'), p_effective: n(f, 'effective'), p_notes: n(f, 'notes') }), 'Promotion case opened.')
}
export async function recommendAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_recommend_promotion', { p_case_id: n(f, 'case_id'), p_notes: n(f, 'notes') }), 'Recommendation submitted.')
}
export async function decideAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_decide_promotion', { p_case_id: n(f, 'case_id'), p_decision: s(f, 'decision'), p_notes: n(f, 'notes') }), 'Decision recorded.')
}
export async function withdrawAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_withdraw_promotion', { p_case_id: n(f, 'case_id'), p_notes: n(f, 'notes') }), 'Case withdrawn.')
}

// ---- Appointments ------------------------------------------------------------------------------------------------------
export async function recordAppointmentAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_record_appointment', {
    p_user_id: n(f, 'user_id'), p_type_id: n(f, 'type_id'), p_nature: s(f, 'nature') || 'substantive', p_start: n(f, 'start'), p_end: n(f, 'end'),
    p_faculty: n(f, 'faculty_id'), p_department: n(f, 'department_id'), p_unit: n(f, 'unit_id'), p_authority: n(f, 'authority'), p_document: null, p_notes: n(f, 'notes'),
  }), 'Appointment recorded.')
}
export async function endAppointmentAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_end_appointment', { p_id: n(f, 'id'), p_end: n(f, 'end') ?? new Date().toISOString().slice(0, 10), p_notes: n(f, 'notes') }), 'Appointment ended. It stays in the history.')
}
export async function cancelAppointmentAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_cancel_appointment', { p_id: n(f, 'id'), p_reason: s(f, 'reason') }), 'Appointment cancelled. It stays in the history.')
}

// ---- Self-service ----------------------------------------------------------------------------------------------------
export async function submitRequestAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_submit_correction_request', { p_subject: s(f, 'subject'), p_details: n(f, 'details') }), 'Your request was sent to HR.')
}
export async function resolveRequestAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'staff_resolve_correction_request', { p_id: n(f, 'id'), p_status: s(f, 'status'), p_notes: n(f, 'notes') }), 'Request updated.')
}

// ---- Directory ------------------------------------------------------------------------------------------------------------
export async function saveListingAction(f: FormData) {
  const fields: Record<string, unknown> = {
    profile_level: s(f, 'profile_level') || 'full', audience: s(f, 'audience') || 'institution',
    audience_faculty_id: s(f, 'audience_faculty_id'), audience_department_id: s(f, 'audience_department_id'),
    official_email: s(f, 'official_email'), office_phone: s(f, 'office_phone'), office_location: s(f, 'office_location'),
    office_hours: s(f, 'office_hours'), biography: s(f, 'biography'),
    show_email: bool(f, 'show_email'), show_phone: bool(f, 'show_phone'), show_location: bool(f, 'show_location'), show_hours: bool(f, 'show_hours'),
    show_biography: bool(f, 'show_biography'), show_photo: bool(f, 'show_photo'), show_course_link: bool(f, 'show_course_link'),
    display_order: num(f, 'display_order') ?? 0,
  }
  await run(f, sb => archiveRpc(sb, 'directory_save_listing', { p_user_id: n(f, 'user_id'), p_fields: fields }), 'Listing saved. Changes to a published listing wait for a publisher.')
}
export async function listingStatusAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'directory_set_status', { p_id: n(f, 'id'), p_status: s(f, 'status') }), 'Status updated.')
}
export async function publishListingAction(f: FormData) {
  const raw = s(f, 'publish_at')
  const when = raw && !Number.isNaN(new Date(raw).getTime()) ? new Date(raw).toISOString() : null
  await run(f, sb => archiveRpc(sb, 'directory_publish_listing', { p_id: n(f, 'id'), p_publish_at: when }), when ? 'Publication scheduled.' : 'Published.')
}
export async function discardDraftAction(f: FormData) {
  await run(f, sb => archiveRpc(sb, 'directory_discard_draft', { p_id: n(f, 'id') }), 'Pending changes discarded.')
}