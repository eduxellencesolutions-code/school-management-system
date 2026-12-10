'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

// Error codes are translated in the UI (messages: reportErr.*).
// `message` stays English as a fallback for callers that don't translate yet.
type ErrCode =
  | 'not_found' | 'published_locked' | 'not_allowed' | 'only_class_teacher' | 'only_draft'
  | 'only_principal' | 'only_submitted' | 'only_admin' | 'needs_approval' | 'no_permission' | 'failed'

const MESSAGES: Record<ErrCode, string> = {
  not_found: 'Report not found',
  published_locked: 'This report is published and locked. Ask an administrator to unlock it.',
  not_allowed: 'You are not allowed to do this.',
  only_class_teacher: 'Only the class teacher can submit this report for approval',
  only_draft: 'Only draft reports can be submitted',
  only_principal: 'Only the principal/head teacher can approve this report',
  only_submitted: 'Only submitted reports can be approved',
  only_admin: 'Only administrators can do this',
  needs_approval: 'This report must be approved by the principal before it can be locked',
  no_permission: 'You may not have permission to update this report',
  failed: 'The action failed. Please try again.',
}

function fail(code: ErrCode) {
  return { success: false as const, code, message: MESSAGES[code] }
}

// ── Notification helpers ──

async function notifyPrincipals(supabase: any, report: any, reportId: string, submitterId: string) {
  try {
    const { data: principals } = await supabase
      .from('users')
      .select('id')
      .eq('organization_id', report.organization_id)
      .eq('role', 'principal')

    if (!principals?.length) return

    const { data: group } = await supabase
      .from('groups').select('name').eq('id', report.group_id).single()

    const { data: submitter } = await supabase
      .from('users').select('name').eq('id', submitterId).single()

    const submitterName = submitter?.name || 'A teacher'
    const className = group?.name ?? 'A class'

    const rows = principals.map((p: any) => ({
      user_id: p.id,
      organization_id: report.organization_id,
      type: 'report_submitted',
      report_id: reportId,
      title: 'Report submitted for approval',
      body: `${className} report was submitted for your approval by ${submitterName}`,
      metadata: {
        link: `/reports/${reportId}`,
        category: 'reports',
        i18n: { key: 'notifications.reportSubmitted', params: { className, submitterName } },
      },
    }))

    const { error } = await supabase.from('notifications').insert(rows)
    if (error) console.error('Error inserting notifications:', error)
  } catch (error) {
    console.error('Error notifying principals:', error)
    // Don't throw: a notification failure must not break the main flow
  }
}

async function notifyAdmins(supabase: any, report: any, reportId: string, approverId: string) {
  try {
    const { data: admins } = await supabase
      .from('users')
      .select('id')
      .eq('organization_id', report.organization_id)
      .in('role', ['admin', 'school_admin'])

    if (!admins?.length) return

    const { data: group } = await supabase
      .from('groups').select('name').eq('id', report.group_id).single()

    const { data: approver } = await supabase
      .from('users').select('name').eq('id', approverId).single()

    const approverName = approver?.name || 'The principal'
    const className = group?.name ?? 'A class'

    const rows = admins.map((a: any) => ({
      user_id: a.id,
      organization_id: report.organization_id,
      type: 'report_approved',
      report_id: reportId,
      title: 'Report approved',
      body: `${className} report was approved by ${approverName} and is ready to lock`,
      metadata: {
        link: `/reports/${reportId}`,
        category: 'reports',
        i18n: { key: 'notifications.reportApproved', params: { className, approverName } },
      },
    }))

    const { error } = await supabase.from('notifications').insert(rows)
    if (error) console.error('Error inserting notifications:', error)
  } catch (error) {
    console.error('Error notifying admins:', error)
  }
}

async function getReportContext(reportId: string) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users').select('organization_id, role').eq('id', user.id).single()

  const { data: report } = await supabase
    .from('reports').select('group_id, organization_id, created_by, report_status').eq('id', reportId).single()

  if (!report) return { report: null, user, isAdmin: false, isSolo: false, isClassTeacher: false, isPrincipal: false }

  // Both 'admin' and 'school_admin' are valid roles in the enum
  const isAdmin = profile?.role === 'admin' || profile?.role === 'school_admin'
  const isSolo = !profile?.organization_id
  const isPrincipal = profile?.role === 'principal'

  let isClassTeacher = false
  if (!isSolo && !isAdmin) {
    const { data: assignment } = await supabase
      .from('teacher_assignments')
      .select('id')
      .eq('teacher_id', user.id)
      .eq('class_id', report.group_id)
      .eq('role', 'class_teacher')
      .maybeSingle()
    isClassTeacher = !!assignment
  }

  return { report, user, isAdmin, isSolo, isClassTeacher, isPrincipal }
}

export async function saveStudentRemarks(reportId: string, remarks: Record<string, { teacher_remark?: string; principal_remark?: string }>) {
  const { report, isAdmin, isSolo, isClassTeacher } = await getReportContext(reportId)
  // `error` is kept (existing callers read it); `code` is the translatable key.
  if (!report) return { error: MESSAGES.not_found, code: 'not_found' as ErrCode }
  if (report.report_status === 'published') return { error: MESSAGES.published_locked, code: 'published_locked' as ErrCode }
  if (!isAdmin && !isSolo && !isClassTeacher) return { error: MESSAGES.not_allowed, code: 'not_allowed' as ErrCode }

  const supabase = await createClient()
  const { error } = await supabase.from('reports').update({ student_remarks: remarks }).eq('id', reportId)

  if (error) {
    console.error('Error saving remarks:', error)
    return { error: MESSAGES.failed, code: 'failed' as ErrCode }
  }

  revalidatePath(`/reports/${reportId}`)
  return { success: true }
}

// Only the class teacher can submit
export async function submitReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const { report, isClassTeacher, user } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isClassTeacher) return fail('only_class_teacher')
  if (report.report_status !== 'draft') return fail('only_draft')

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reports')
    .update({
      report_status: 'submitted',
      submitted_by: user!.id,
      submitted_at: new Date().toISOString(),
    })
    .eq('id', reportId)
    .select('id')

  if (error) return fail('failed')
  if (!data || data.length === 0) return fail('no_permission')

  try {
    await notifyPrincipals(supabase, report, reportId, user!.id)
  } catch (notifyError) {
    console.error('Notification failed (submission still succeeded):', notifyError)
  }

  revalidatePath(`/reports/${reportId}`)
  revalidatePath('/reports')
  return { success: true as const }
}

// Principal approves the report
export async function approveReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const { report, isPrincipal, user } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isPrincipal) return fail('only_principal')
  if (report.report_status !== 'submitted') return fail('only_submitted')

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reports')
    .update({
      report_status: 'approved',
      approved_by: user!.id,
      approved_at: new Date().toISOString(),
    })
    .eq('id', reportId)
    .select('id')

  if (error) {
    console.error('Approve update error:', error)
    return fail('failed')
  }
  if (!data || data.length === 0) {
    console.error('No rows updated: RLS may be blocking this update')
    return fail('no_permission')
  }

  try {
    await notifyAdmins(supabase, report, reportId, user!.id)
  } catch (notifyError) {
    console.error('Notification failed (approval still succeeded):', notifyError)
  }

  revalidatePath(`/reports/${reportId}`)
  revalidatePath('/reports')
  return { success: true as const }
}

// Only admin can publish, and only after approval (solo teachers bypass)
export async function publishReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const { report, isAdmin, isSolo, user } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isAdmin && !isSolo) return fail('only_admin')
  if (!isSolo && report.report_status !== 'approved') return fail('needs_approval')

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reports')
    .update({
      report_status: 'published',
      published_by: user!.id,
      published_at: new Date().toISOString(),
    })
    .eq('id', reportId)
    .select('id')

  if (error) return fail('failed')
  if (!data || data.length === 0) return fail('no_permission')

  revalidatePath(`/reports/${reportId}`)
  revalidatePath('/reports')
  return { success: true as const }
}

export async function unpublishReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const { report, isAdmin, isSolo } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isAdmin && !isSolo) return fail('only_admin')

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reports')
    .update({ report_status: 'submitted', published_by: null, published_at: null })
    .eq('id', reportId)
    .select('id')

  if (error) return fail('failed')
  if (!data || data.length === 0) return fail('no_permission')

  revalidatePath(`/reports/${reportId}`)
  revalidatePath('/reports')
  return { success: true as const }
}

export async function archiveReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const { report, isAdmin, isSolo } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isAdmin && !isSolo) return fail('only_admin')

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reports')
    .update({ report_status: 'archived' })
    .eq('id', reportId)
    .select('id')

  if (error) return fail('failed')
  if (!data || data.length === 0) return fail('no_permission')

  revalidatePath(`/reports/${reportId}`)
  revalidatePath('/reports')
  return { success: true as const }
}

export async function unarchiveReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const { report, isAdmin, isSolo } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isAdmin && !isSolo) return fail('only_admin')

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reports')
    .update({ report_status: 'published' })
    .eq('id', reportId)
    .select('id')

  if (error) return fail('failed')
  if (!data || data.length === 0) return fail('no_permission')

  revalidatePath('/reports')
  revalidatePath('/reports/archive')
  return { success: true as const }
}

// Soft delete; also handles permanent delete
export async function softDeleteReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const permanent = formData.get('permanent') === 'true'

  const { report, isAdmin, isSolo, user } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isAdmin && !isSolo) return fail('only_admin')

  const supabase = await createClient()

  if (permanent) {
    const { data, error } = await supabase
      .from('reports')
      .delete()
      .eq('id', reportId)
      .select('id')

    if (error) return fail('failed')
    if (!data || data.length === 0) return fail('no_permission')

    revalidatePath('/reports')
    revalidatePath('/reports/trash')
    return { success: true as const, message: 'Report permanently deleted' }
  }

  const { data, error } = await supabase
    .from('reports')
    .update({
      deleted: true,
      deleted_by: user!.id,
      deleted_at: new Date().toISOString(),
    })
    .eq('id', reportId)
    .select('id')

  if (error) return fail('failed')
  if (!data || data.length === 0) return fail('no_permission')

  revalidatePath('/reports')
  revalidatePath('/reports/trash')
  revalidatePath('/dashboard')
  return { success: true as const, message: 'Report moved to trash' }
}

export async function restoreReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const { report, isAdmin, isSolo } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isAdmin && !isSolo) return fail('only_admin')

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reports')
    .update({ deleted: false, deleted_by: null, deleted_at: null })
    .eq('id', reportId)
    .select('id')

  if (error) return fail('failed')
  if (!data || data.length === 0) return fail('no_permission')

  revalidatePath('/reports')
  revalidatePath('/reports/trash')
  return { success: true as const }
}

export async function permanentlyDeleteReport(formData: FormData) {
  const reportId = formData.get('id') as string
  const { report, isAdmin, isSolo } = await getReportContext(reportId)
  if (!report) return fail('not_found')
  if (!isAdmin && !isSolo) return fail('only_admin')

  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reports')
    .delete()
    .eq('id', reportId)
    .select('id')

  if (error) return fail('failed')
  if (!data || data.length === 0) return fail('no_permission')

  revalidatePath('/reports')
  revalidatePath('/reports/trash')
  return { success: true as const }
}