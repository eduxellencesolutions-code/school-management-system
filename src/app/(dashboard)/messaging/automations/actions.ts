'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireMessagingAdmin } from '@/lib/messaging/access'
import { analyseSms, findUnknownFields } from '@/lib/messaging/sms'
import { TEMPLATE_FIELDS, TEMPLATE_KEYS } from '@/lib/messaging/automation-templates'
import { runAutomations, sendQueuedUntil } from '@/lib/messaging/automation'

const BASE = '/messaging/automations'
const ROLES = ['principal', 'proprietor']

function finish(kind: 'ok' | 'error', message: string): never {
  revalidatePath(BASE)
  redirect(`${BASE}?${kind}=${encodeURIComponent(message)}`)
}

export async function saveAutomations(formData: FormData) {
  const { supabase, orgId, userId } = await requireMessagingAdmin()

  const templates: Record<string, string> = {}
  for (const key of TEMPLATE_KEYS) {
    const raw = String(formData.get(`tpl_${key}`) ?? '').replace(/\r\n/g, '\n').trim()
    if (!raw) continue
    if (raw.length > 480) finish('error', 'A message is too long. Keep each one under 480 characters.')
    const unknown = findUnknownFields(raw, TEMPLATE_FIELDS[key])
    if (unknown.length) finish('error', `Unknown field ${unknown.map((u) => `{${u}}`).join(', ')} in "${key.replace('_', ' ')}". Allowed: ${TEMPLATE_FIELDS[key].map((f) => `{${f}}`).join(', ')}.`)
    if (analyseSms(raw).segments > 3) finish('error', 'A message would need more than 3 SMS parts. Please shorten it.')
    templates[key] = raw
  }

  const staffRoles = formData.getAll('staff_roles').map(String).filter((r) => ROLES.includes(r))
  const absenceStaff = formData.get('absence_staff_enabled') === 'on'
  if (absenceStaff && staffRoles.length === 0) finish('error', 'Choose who should get the daily absence summary.')

  const { error } = await (supabase as any).from('message_automation_settings').upsert(
    {
      organization_id: orgId,
      results_enabled: formData.get('results_enabled') === 'on',
      absence_parent_enabled: formData.get('absence_parent_enabled') === 'on',
      absence_staff_enabled: absenceStaff,
      fee_enabled: formData.get('fee_enabled') === 'on',
      homework_enabled: formData.get('homework_enabled') === 'on',
      invoice_enabled: formData.get('invoice_enabled') === 'on',
      absence_staff_roles: staffRoles,
      templates,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'organization_id' },
  )
  if (error) finish('error', `Could not save your settings: ${error.message}`)
  finish('ok', 'Settings saved.')
}

export async function runAutomationsNow() {
  const { orgId } = await requireMessagingAdmin()
  const started = Date.now()
  const s = await runAutomations({ orgId, budgetMs: 25000 })
  if (!s.ran) finish('error', s.reason ?? 'Could not run.')
  await sendQueuedUntil(started + 50000)
  finish('ok', `Checked ${s.claimed} event${s.claimed === 1 ? '' : 's'}: ${s.queued} message${s.queued === 1 ? '' : 's'} queued, ${s.skipped} skipped, ${s.deferred} waiting.`)
}
