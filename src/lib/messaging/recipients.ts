import { messagingAdminClient } from '@/lib/messaging/admin'
import type { RecipientLearner } from '@/lib/messaging/sms'

// Server-only.
export interface RecipientRow { id: string; phone: string; name: string; learners: RecipientLearner[] }
export interface GroupRow { id: string; name: string; code: string | null; learners: number; guardians: number }

export async function loadRecipients(
  orgId: string,
  opts: { contactIds?: string[] | null; groupIds?: string[] | null; limit?: number } = {},
): Promise<{ rows: RecipientRow[]; error: boolean }> {
  const admin: any = messagingAdminClient()
  const { data, error } = await admin.rpc('message_recipients', {
    p_org: orgId,
    p_contact_ids: opts.contactIds ?? null,
    p_group_ids: opts.groupIds ?? null,
    p_limit: opts.limit ?? 2000,
  })
  if (error) return { rows: [], error: true }
  const rows = ((data ?? []) as any[]).map((r) => ({
    id: r.contact_id as string,
    phone: r.phone_e164 as string,
    name: String(r.display_name ?? '').trim() || 'Parent',
    learners: (Array.isArray(r.learners) ? r.learners : []) as RecipientLearner[],
  }))
  return { rows, error: false }
}

export async function loadGroups(orgId: string): Promise<GroupRow[]> {
  const admin: any = messagingAdminClient()
  const [g, c] = await Promise.all([
    admin.from('groups').select('id, name, code').eq('organization_id', orgId).eq('is_active', true).order('name').limit(500),
    admin.rpc('group_recipient_counts', { p_org: orgId }),
  ])
  const counts = new Map<string, { learners: number; guardians: number }>()
  for (const r of (c.data ?? []) as any[]) counts.set(r.group_id, { learners: Number(r.learners), guardians: Number(r.guardians) })
  return ((g.data ?? []) as any[]).map((x) => ({
    id: x.id,
    name: x.name,
    code: x.code ?? null,
    learners: counts.get(x.id)?.learners ?? 0,
    guardians: counts.get(x.id)?.guardians ?? 0,
  }))
}
