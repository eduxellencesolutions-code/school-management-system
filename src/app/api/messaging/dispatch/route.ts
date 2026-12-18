// Called by the Send message screen after messages are queued: sends the next batch for any school's queue.
// Only counts are returned. Signed-in school administrators only.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { getRequestUserId, getServiceClient } from '@/lib/auth/requestUser'
import { MESSAGING_ADMIN_ROLES } from '@/lib/messaging/access'
import { dispatchQueuedMessages } from '@/lib/messaging/dispatch'

export async function POST(request: NextRequest) {
  const userId = await getRequestUserId(request)
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin: any = getServiceClient()
  const { data: profile } = await admin.from('users').select('organization_id, role').eq('id', userId).single()
  if (!profile?.organization_id || !MESSAGING_ADMIN_ROLES.includes(String(profile.role))) {
    return NextResponse.json({ error: 'Insufficient role' }, { status: 403 })
  }

  const summary = await dispatchQueuedMessages(20)
  const { count } = await admin
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', profile.organization_id)
    .eq('status', 'queued')

  return NextResponse.json({ ...summary, remainingQueued: count ?? 0 })
}
