'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export async function recordAdjustment(formData: FormData) {
  const org = String(formData.get('org') ?? '')
  const term = String(formData.get('term') ?? '')
  const type = String(formData.get('type') ?? '')
  const amount = Number(formData.get('amount'))
  const note = String(formData.get('note') ?? '').trim()
  const confirmed = formData.get('confirm') === 'on'
  const back = `/class-billing?org=${encodeURIComponent(org)}&term=${encodeURIComponent(term)}`
  const fail = (msg: string): never => redirect(`${back}&error=${encodeURIComponent(msg)}`)

  if (!org || !term || !['refund', 'adjustment'].includes(type) || !Number.isFinite(amount) || amount === 0) {
    fail('Choose a school, a term, a type and a non-zero amount.')
  }
  if (type === 'refund' && !confirmed) fail('Confirm that the money has been refunded in the payment gateway.')

  const supabase: any = await createClient()
  const { error } = await supabase.rpc('record_class_billing_adjustment', {
    p_org: org,
    p_term: term,
    p_type: type,
    p_amount_usd: amount,
    p_note: note,
  })
  if (error) {
    if (error.code === '42501') fail('Only super admins can record refunds or adjustments.')
    fail(error.code === 'P0001' ? error.message : 'Could not record this entry. Please try again.')
  }
  revalidatePath('/class-billing')
  redirect(`${back}&done=1`)
}