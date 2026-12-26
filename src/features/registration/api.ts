// Data layer for course registration and amendment requests.
import { createClient } from '@/lib/supabase/client';

// Thin wrapper so every call uses the app's browser client.
const supabase = {
  rpc: (fn: string, args: Record<string, unknown>) => (createClient() as any).rpc(fn, args),
  from: (table: string) => (createClient() as any).from(table),
  auth: { getUser: () => createClient().auth.getUser() },
};

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export type Course = {
  id: string; code: string; name: string; credit_unit: number;
  already_registered?: boolean; prerequisite_satisfied?: boolean; is_carryover?: boolean; label?: string;
};
export type ElectiveGroup = {
  id: string; name: string; choose_count: number | null; choose_credit_units: number | null;
  min_select: number | null; max_select: number | null; selected_count: number; courses: Course[];
};
export type Options = {
  error?: string; message?: string; curriculum_id?: string;
  credit_limits: { min: number | null; max: number | null };
  registration_window: { state: string; add_drop_open: boolean; opens_at?: string; closes_at?: string; late_closes_at?: string; add_drop_closes_at?: string };
  compulsory_courses: Course[]; elective_groups: ElectiveGroup[]; current_registered_units: number;
};
export type RequestRow = {
  id: string; type: 'late_registration' | 'prerequisite_waiver' | 'extra_units'; course_code: string | null; extra_units: number | null;
  reason: string; status: string; adviser_note: string | null; registry_note: string | null; created_at: string;
};
export type RegStatus = {
  term_id: string; window: Options['registration_window']; window_exception: boolean; extra_units: number;
  exceptions: { id: string; kind: string; course_code: string | null; extra_units: number | null; expires_at: string }[];
  requests: RequestRow[];
};
export type RegisterResult = {
  success: boolean; errors?: string[]; missing_compulsory?: any[]; elective_problems?: any[];
  prerequisite_problems?: any[]; corequisite_problems?: any[]; invalid_subjects?: any[];
  total_units?: number; late?: boolean; override?: boolean; registered_subject_ids?: string[];
};

export const getRegistrationOptions = (learnerId: string) => rpc<Options>('get_student_registration_options', { p_learner_id: learnerId });
export const getRegistrationStatus = (learnerId: string) => rpc<RegStatus>('get_student_registration_status', { p_learner_id: learnerId });
export const registerCourses = (learnerId: string, subjectIds: string[], overrideReason?: string) =>
  rpc<RegisterResult>('register_student_courses', { p_learner_id: learnerId, p_subject_ids: subjectIds, p_override_reason: overrideReason || null });
export const dropCourse = (learnerId: string, subjectId: string, reason?: string) =>
  rpc<{ success: boolean }>('drop_registered_course', { p_learner_id: learnerId, p_subject_id: subjectId, p_reason: reason || null });

export const requestAmendment = (a: { learnerId: string; type: RequestRow['type']; reason: string; courseId?: string; extraUnits?: number }) =>
  rpc<{ request_id: string; status: string }>('request_registration_amendment', {
    p_learner_id: a.learnerId, p_type: a.type, p_reason: a.reason, p_course_id: a.courseId ?? null, p_extra_units: a.extraUnits ?? null,
  });
export const adviserDecide = (requestId: string, approve: boolean, note?: string) =>
  rpc('adviser_decide_amendment', { p_request_id: requestId, p_approve: approve, p_note: note || null });
export const registryDecide = (requestId: string, approve: boolean, note?: string, validDays?: number) =>
  rpc('registry_decide_amendment', { p_request_id: requestId, p_approve: approve, p_note: note || null, p_valid_days: validDays ?? null });
export const cancelAmendment = (requestId: string) => rpc('cancel_registration_amendment', { p_request_id: requestId });

export type QueueRow = {
  id: string; request_type: string; status: string; reason: string; extra_units: number | null; created_at: string; adviser_note: string | null;
  learners: { first_name: string; last_name: string } | null; tertiary_courses: { code: string; title: string } | null;
};
export async function listQueue(status: 'pending_adviser' | 'pending_registry'): Promise<QueueRow[]> {
  const { data, error } = await supabase
    .from('registration_amendment_requests')
    .select('id, request_type, status, reason, extra_units, created_at, adviser_note, learners(first_name, last_name), tertiary_courses(code, title)')
    .eq('status', status)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as QueueRow[];
}

// ---- configuration (admin / Registry) ----
export async function listTerms() {
  const { data, error } = await supabase.from('terms').select('id, name, semester').order('start_date', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}
export async function listWindows() {
  const { data, error } = await supabase.from('registration_windows')
    .select('id, term_id, programme_id, level, opens_at, closes_at, late_closes_at, add_drop_closes_at, is_active, terms(name)').order('opens_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}
export async function saveWindow(w: { term_id: string; opens_at: string; closes_at: string; late_closes_at?: string | null; add_drop_closes_at?: string | null; programme_id?: string | null; level?: string | null }) {
  const { data: u } = await supabase.auth.getUser();
  const { data: me, error: e1 } = await supabase.from('users').select('organization_id').eq('id', u.user?.id ?? '').single();
  if (e1) throw new Error(e1.message);
  const { error } = await supabase.from('registration_windows').insert({ organization_id: me.organization_id, ...w });
  if (error) throw new Error(error.message);
}
export async function setWindowActive(id: string, isActive: boolean) {
  const { error } = await supabase.from('registration_windows').update({ is_active: isActive }).eq('id', id);
  if (error) throw new Error(error.message);
}
export async function listCourses() {
  const { data, error } = await supabase.from('tertiary_courses').select('id, code, title').order('code');
  if (error) throw new Error(error.message);
  return data ?? [];
}
export async function listPrerequisites() {
  const { data, error } = await supabase.from('course_prerequisites')
    .select('id, kind, is_active, course:course_id(code, title), requires:requires_course_id(code, title)').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as any[];
}
export async function addPrerequisite(courseId: string, requiresId: string, kind: 'prerequisite' | 'corequisite') {
  const { data: u } = await supabase.auth.getUser();
  const { data: me, error: e1 } = await supabase.from('users').select('organization_id').eq('id', u.user?.id ?? '').single();
  if (e1) throw new Error(e1.message);
  const { error } = await supabase.from('course_prerequisites').insert({ organization_id: me.organization_id, course_id: courseId, requires_course_id: requiresId, kind });
  if (error) throw new Error(error.message);
}
export async function setPrerequisiteActive(id: string, isActive: boolean) {
  const { error } = await supabase.from('course_prerequisites').update({ is_active: isActive }).eq('id', id);
  if (error) throw new Error(error.message);
}
