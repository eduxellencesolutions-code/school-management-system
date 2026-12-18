'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireMessagingAdmin } from '@/lib/messaging/access'
import { messagingAdminClient } from '@/lib/messaging/admin'

const BASE = '/messaging/contacts'
const CHANNELS = ['sms', 'whatsapp']
const PURPOSES = ['academic', 'administrative', 'fee_reminder', 'emergency', 'marketing', 'general']
const CONSENT_STATUSES = ['granted', 'denied', 'withdrawn']
const CONTACT_TYPES = ['parent', 'guardian', 'student', 'staff', 'alumni', 'other']

function finish(kind: 'ok' | 'error', message: string): never {
  revalidatePath(BASE)
  redirect(`${BASE}?${kind}=${encodeURIComponent(message)}`)
}

async function ownsContact(
  supabase: Awaited<ReturnType<typeof requireMessagingAdmin>>['supabase'],
  contactId: string,
  orgId: string
) {
  if (!contactId) return false
  const { data } = await supabase
    .from('contacts')
    .select('id')
    .eq('id', contactId)
    .eq('organization_id', orgId)
    .maybeSingle()
  return !!data
}

export async function syncFromLearners() {
  const { supabase, orgId } = await requireMessagingAdmin()
  const { data, error } = await supabase.rpc('sync_contacts_from_learners', { p_org: orgId })
  if (error) finish('error', 'Could not import contacts from student records.')
  finish(
    'ok',
    `Added ${data?.added ?? 0} contacts. Skipped ${data?.invalid_numbers ?? 0} invalid and ${data?.missing_numbers ?? 0} missing phone numbers.`
  )
}

export async function addContact(formData: FormData) {
  const { supabase, orgId, userId } = await requireMessagingAdmin()
  const first = String(formData.get('first_name') ?? '').trim()
  const last = String(formData.get('last_name') ?? '').trim()
  const type = String(formData.get('contact_type') ?? 'guardian')
  const rawPhone = String(formData.get('phone') ?? '')

  if (!first || first.length > 80 || last.length > 80) finish('error', 'Enter a first name (and a last name under 80 characters).')
  if (!CONTACT_TYPES.includes(type)) finish('error', 'Choose a valid contact type.')

  const { data: phone } = await supabase.rpc('normalize_phone_e164', { p_raw: rawPhone })
  if (!phone) finish('error', 'Enter a valid phone number, for example 08031234567 or +2348031234567.')

  const { error } = await supabase.from('contacts').insert({
    organization_id: orgId,
    contact_type: type,
    first_name: first,
    last_name: last || null,
    display_name: [first, last].filter(Boolean).join(' '),
    phone_e164: phone,
    source: 'manual_entry',
    tags: [],
    is_active: true,
    created_by: userId,
  })
  if (error) finish('error', error.code === '23505' ? 'A contact with this phone number already exists.' : 'Could not save the contact.')
  finish('ok', 'Contact added.')
}

export async function setContactActive(formData: FormData) {
  const { supabase, orgId } = await requireMessagingAdmin()
  const id = String(formData.get('contact_id') ?? '')
  const active = String(formData.get('active') ?? '') === 'true'
  if (!(await ownsContact(supabase, id, orgId))) finish('error', 'Contact not found.')
  const { error } = await supabase.from('contacts').update({ is_active: active }).eq('id', id).eq('organization_id', orgId)
  if (error) finish('error', 'Could not update the contact.')
  finish('ok', active ? 'Contact reactivated.' : 'Contact deactivated.')
}

export async function recordConsent(formData: FormData) {
  const { supabase, orgId } = await requireMessagingAdmin()
  const contactId = String(formData.get('contact_id') ?? '')
  const channel = String(formData.get('channel') ?? '')
  const purpose = String(formData.get('purpose') ?? '')
  const status = String(formData.get('status') ?? '')
  const notes = String(formData.get('notes') ?? '').trim().slice(0, 300)

  if (!CHANNELS.includes(channel) || !PURPOSES.includes(purpose) || !CONSENT_STATUSES.includes(status)) {
    finish('error', 'Choose a channel, purpose and status.')
  }
  if (!(await ownsContact(supabase, contactId, orgId))) finish('error', 'Contact not found.')

  const now = new Date().toISOString()
  const { error } = await messagingAdminClient().from('contact_consent').insert({
    organization_id: orgId,
    contact_id: contactId,
    channel,
    purpose,
    status,
    lawful_basis: 'consent',
    source: 'manual_entry',
    granted_at: status === 'granted' ? now : null,
    withdrawn_at: status === 'withdrawn' ? now : null,
    notes: notes || null,
  })
  if (error) finish('error', 'Could not record consent.')
  finish('ok', 'Consent recorded.')
}

export async function suppressContact(formData: FormData) {
  const { supabase, orgId } = await requireMessagingAdmin()
  const contactId = String(formData.get('contact_id') ?? '')
  const channel = String(formData.get('channel') ?? '')
  const reason = String(formData.get('reason') ?? '').trim().slice(0, 200)

  if (!CHANNELS.includes(channel)) finish('error', 'Choose a channel.')
  if (reason.length < 3) finish('error', 'Give a short reason for blocking this contact.')
  if (!(await ownsContact(supabase, contactId, orgId))) finish('error', 'Contact not found.')

  const { error } = await messagingAdminClient().from('contact_suppression').insert({
    organization_id: orgId,
    contact_id: contactId,
    channel,
    reason,
    source: 'admin',
  })
  if (error) finish('error', error.code === '23505' ? 'This contact is already blocked on that channel.' : 'Could not block the contact.')
  finish('ok', 'Contact blocked on that channel. This cannot be undone.')
}
