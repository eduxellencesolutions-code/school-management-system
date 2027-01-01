'use server'

// Server actions for schools on the governed results workflow. Every rule (who may do what, what blocks submission,
// locking, audit) is enforced in the database; these functions only call it and shape the answer for the screens.
// They return { success, message } like the existing report actions so the same buttons can use them.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getServiceClient } from '@/lib/auth/requestUser'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { dispatchQueuedMessages } from '@/lib/messaging/dispatch'

type Fail = { success: false; message: string; blocking?: any[]; warnings?: any[] }
type Ok<T = Record<string, unknown>> = { success: true } & T

const APP_URL = (process.env.NEXT_PUBLIC_RESULTS_URL || 'https://results.eduxellence.org').replace(/\/+$/, '')

function fail(message: string, extra?: { blocking?: any[]; warnings?: any[] }): Fail {
  return { success: false, message, ...extra }
}

async function session() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return { supabase, user }
}

// Calls a workflow function as the signed-in user, so the database sees who is acting.
async function callAsUser(fn: string, args: Record<string, unknown>): Promise<Ok<{ data: any }> | Fail> {
  const { supabase } = await session()
  const { data, error } = await supabase.rpc(fn, args)
  if (error) return fail(error.message)
  if (data && data.ok === false) {
    return fail('Some checks must be fixed first.', { blocking: data.blocking ?? [], warnings: data.warnings ?? [] })
  }
  return { success: true, data }
}

async function runIdOf(reportId: string): Promise<string | null> {
  const { supabase } = await session()
  const { data } = await supabase.from('reports').select('run_id').eq('id', reportId).maybeSingle()
  return (data as any)?.run_id ?? null
}

function refresh(reportId?: string) {
  if (reportId) revalidatePath(`/reports/${reportId}`)
  revalidatePath('/reports')
  revalidatePath('/reports/requests')
}

// ---------------------------------------------------------------- class teacher
export async function generateGovernedReport(groupId: string) {
  const r = await callAsUser('rw_generate', { p_group: groupId })
  if (!r.success) return r
  refresh(r.data?.report_id)
  return { success: true as const, runId: r.data?.run_id as string, reportId: r.data?.report_id as string, versionNo: r.data?.version_no as number }
}

export async function checkGovernedReport(groupId: string) {
  const r = await callAsUser('rw_validate_run', { p_group: groupId })
  if (!r.success) return r
  return { success: true as const, blocking: (r.data?.blocking ?? []) as any[], warnings: (r.data?.warnings ?? []) as any[] }
}

export async function submitGovernedReport(reportId: string) {
  const runId = await runIdOf(reportId)
  if (!runId) return fail('This report is not part of the results workflow.')
  const r = await callAsUser('rw_submit', { p_run: runId })
  if (!r.success) return r
  refresh(reportId)
  return { success: true as const }
}

// ---------------------------------------------------------------- Principal
export async function approveGovernedReport(reportId: string) {
  const runId = await runIdOf(reportId)
  if (!runId) return fail('This report is not part of the results workflow.')
  const r = await callAsUser('rw_approve', { p_run: runId })
  if (!r.success) return r
  refresh(reportId)
  return { success: true as const, selfApproval: !!r.data?.self_approval }
}

export async function returnGovernedReport(reportId: string, reason: string) {
  const why = String(reason ?? '').trim()
  if (!why) return fail('Please give the reason for returning this report.')
  const runId = await runIdOf(reportId)
  if (!runId) return fail('This report is not part of the results workflow.')
  const r = await callAsUser('rw_return', { p_run: runId, p_reason: why })
  if (!r.success) return r
  refresh(reportId)
  return { success: true as const }
}

// ---------------------------------------------------------------- School Administrator
export async function publishGovernedReport(reportId: string) {
  const runId = await runIdOf(reportId)
  if (!runId) return fail('This report is not part of the results workflow.')
  const r = await callAsUser('rw_publish', { p_run: runId })
  if (!r.success) return r
  const publicationId = r.data?.publication_id as string

  // When the school has asked for it, parent notices go out straight after publishing. If the wallet cannot cover them,
  // nothing is sent: the batch waits for funds and the administrator is told to top up.
  let notified: string | null = null
  try {
    const { supabase, user } = await session()
    const { data: prof } = await supabase.from('users').select('organization_id').eq('id', user.id).maybeSingle()
    const orgId = (prof as any)?.organization_id as string | undefined
    if (orgId) {
      const { data: st } = await (getServiceClient() as any)
        .from('result_workflow_settings').select('auto_notify_parents').eq('organization_id', orgId).maybeSingle()
      if (st?.auto_notify_parents) {
        const sent: any = await sendParentNotifications(publicationId)
        notified = sent?.success ? (sent.skipped ?? 'sent') : String(sent?.message ?? 'failed')
      }
    }
  } catch (e) {
    console.error('[results publish] automatic parent notice failed', e)
    notified = 'failed'
  }

  refresh(reportId)
  return {
    success: true as const,
    publicationId,
    studentCount: r.data?.student_count as number,
    material: !!r.data?.material,
    notified,
  }
}

// ---------------------------------------------------------------- corrections
export async function requestCorrection(reportId: string, reason: string) {
  const why = String(reason ?? '').trim()
  if (!why) return fail('Please explain what needs to be corrected.')
  const runId = await runIdOf(reportId)
  if (!runId) return fail('This report is not part of the results workflow.')
  const r = await callAsUser('rw_request_correction', { p_run: runId, p_reason: why })
  if (!r.success) return r
  refresh(reportId)
  return { success: true as const, correctionId: r.data?.correction_id as string }
}

export async function decideCorrection(correctionId: string, authorise: boolean, note: string, reportId?: string) {
  const r = await callAsUser('rw_decide_correction', { p_correction: correctionId, p_authorise: !!authorise, p_note: String(note ?? '').trim() })
  if (!r.success) return r
  refresh(reportId)
  return { success: true as const, status: r.data?.status as string }
}

export async function reopenForCorrection(correctionId: string, reportId?: string) {
  const r = await callAsUser('rw_reopen_for_correction', { p_correction: correctionId })
  if (!r.success) return r
  refresh(reportId)
  return { success: true as const }
}

// ---------------------------------------------------------------- parent notifications (wallet-charged)
async function publicationFor(publicationId: string) {
  const { supabase } = await session()
  const { data } = await supabase
    .from('result_publications')
    .select('id, version_no, change_summary')
    .eq('id', publicationId)
    .maybeSingle()
  if (!data) return null
  const material = !!(data as any).change_summary?.material
  const version = Number((data as any).version_no ?? 1)
  const kind: 'published' | 'corrected' | null = version <= 1 ? 'published' : material ? 'corrected' : null
  return { id: (data as any).id as string, kind }
}

export async function estimateParentNotifications(publicationId: string) {
  const { user } = await session()
  const pub = await publicationFor(publicationId)
  if (!pub) return fail('Publication not found.')
  if (!pub.kind) return { success: true as const, skipped: 'no_material_change' as const }
  const rate = await getUsdToNgn()
  if (!rate) return fail('The exchange rate is unavailable right now. Please try again shortly.')
  const { data, error } = await (getServiceClient() as any).rpc('rw_notification_estimate', {
    p_publication: pub.id, p_kind: pub.kind, p_actor: user.id, p_fx: rate, p_link: `${APP_URL}/access`,
  })
  if (error) return fail(error.message)
  return { success: true as const, kind: pub.kind, estimate: data as Record<string, any> }
}

// Sends now. If the wallet cannot cover it, nothing is sent: the batch waits and the administrator is told to top up.
export async function sendParentNotifications(publicationId: string) {
  const { user } = await session()
  const pub = await publicationFor(publicationId)
  if (!pub) return fail('Publication not found.')
  if (!pub.kind) return { success: true as const, skipped: 'no_material_change' as const }
  const rate = await getUsdToNgn()
  if (!rate) return fail('The exchange rate is unavailable right now. Please try again shortly.')
  const admin: any = getServiceClient()
  const { data, error } = await admin.rpc('rw_send_notifications', {
    p_publication: pub.id, p_kind: pub.kind, p_actor: user.id, p_fx: rate, p_link: `${APP_URL}/access`,
  })
  if (error) return fail(error.message)
  if (!data?.ok) {
    return { success: false as const, message: 'insufficient_balance', requiredNgn: data?.required_ngn, balanceNgn: data?.balance_ngn, batchId: data?.batch_id }
  }
  await sendQueuedNow(admin, data.batch_id)
  revalidatePath('/reports')
  return { success: true as const, batchId: data.batch_id as string, queued: data.queued ?? 0, skipped: data.skipped ?? 0 }
}

export async function retryParentNotifications(batchId: string) {
  const { user } = await session()
  const rate = await getUsdToNgn()
  if (!rate) return fail('The exchange rate is unavailable right now. Please try again shortly.')
  const admin: any = getServiceClient()
  const { data, error } = await admin.rpc('rw_retry_notifications', { p_batch: batchId, p_actor: user.id, p_fx: rate, p_link: `${APP_URL}/access` })
  if (error) return fail(error.message)
  await sendQueuedNow(admin, batchId)
  revalidatePath('/reports')
  return { success: true as const, retried: data?.retried ?? 0 }
}

export async function refreshNotificationBatch(batchId: string) {
  await session()
  const { data, error } = await (getServiceClient() as any).rpc('rw_sync_batch', { p_batch: batchId })
  if (error) return fail(error.message)
  return { success: true as const, status: data }
}

// Sends what was just queued instead of waiting for the daily sweep. A few rounds only; the rest goes out on the next sweep.
async function sendQueuedNow(admin: any, batchId: string) {
  try {
    for (let i = 0; i < 4; i++) {
      const s = await dispatchQueuedMessages(25)
      if (s.claimed === 0) break
    }
  } catch (e) {
    console.error('[results notify] dispatch failed', e)
  }
  await admin.rpc('rw_sync_batch', { p_batch: batchId })
}
