import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getUsdToNgn } from '@/lib/messaging/fx'
import { dispatchQueuedMessages } from '@/lib/messaging/dispatch'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const APP_URL = (process.env.NEXT_PUBLIC_RESULTS_URL || 'https://results.eduxellence.org').replace(/\/+$/, '')

// POST /api/admin/parents/[parentId]/regenerate
// Sends the parent a new access code by SMS to the phone on file, charged to the school's messaging wallet.
// The code is never shown to staff. It replaces the parent's previous code.
export async function POST(_req: Request, { params }: { params: Promise<{ parentId: string }> }) {
  const { parentId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(parentId)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const supabase: any = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const { data: orgId } = await supabase.rpc('parent_link_org')
  if (!orgId) return NextResponse.json({ error: 'You do not have permission to manage parent accounts.' }, { status: 403 })

  const admin = createAdminClient()
  const { data: links } = await admin.from('parent_learner_links').select('learner_id').eq('parent_id', parentId).limit(100)
  const ids = (links ?? []).map((l: any) => l.learner_id)
  if (ids.length === 0) return NextResponse.json({ error: 'Parent not found' }, { status: 404 })
  const { data: mine } = await admin.from('learners').select('id').in('id', ids).eq('organization_id', orgId).limit(1)
  if (!mine || mine.length === 0) return NextResponse.json({ error: 'Parent does not belong to your organization' }, { status: 403 })

  const rate = await getUsdToNgn()
  if (!rate) return NextResponse.json({ error: 'The exchange rate is unavailable right now. Please try again shortly.' }, { status: 503 })

  const { data, error } = await (admin as any).rpc('parent_send_replacement', { p_parent: parentId, p_fx: rate, p_link: `${APP_URL}/access` })
  if (error) return NextResponse.json({ error: 'Could not send the code. Please try again.' }, { status: 500 })
  if (!data?.ok) {
    if (data?.error === 'insufficient_balance') {
      return NextResponse.json({ error: 'Your messaging wallet does not have enough balance. Top up and try again.' }, { status: 402 })
    }
    if (data?.error === 'not_eligible') {
      return NextResponse.json({ error: 'This parent has no phone number on file, or their portal access is switched off.' }, { status: 422 })
    }
    return NextResponse.json({ error: 'Could not send the code. Please try again.' }, { status: 500 })
  }

  try { await dispatchQueuedMessages(10) } catch (e) { console.error('[regenerate] dispatch failed', e) }
  return NextResponse.json({ success: true, sent: true })
}
