'use server'

import { redirect } from 'next/navigation'
import { messagingAdminClient } from '@/lib/messaging/admin'
import { verifyOptOutToken } from '@/lib/messaging/optout'

export async function confirmOptOut(formData: FormData) {
  const token = String(formData.get('token') ?? '')
  const contactId = verifyOptOutToken(token)
  if (!contactId) redirect(`/o/${encodeURIComponent(token)}`)

  const admin: any = messagingAdminClient()
  const { data, error } = await admin.rpc('opt_out_contact', { p_contact: contactId, p_source: 'optout_link' })
  if (error || !data?.ok) redirect(`/o/${token}?error=1`)
  redirect(`/o/${token}?done=1`)
}
