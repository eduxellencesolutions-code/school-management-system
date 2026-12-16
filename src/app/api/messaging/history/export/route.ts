export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getRequestUserId, getServiceClient } from '@/lib/auth/requestUser'
import { MESSAGING_ADMIN_ROLES } from '@/lib/messaging/access'
import { applyHistoryFilters, csvCell, parseHistoryFilters } from '@/lib/messaging/history'

export async function GET(request: NextRequest) {
  const userId = await getRequestUserId(request)
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin: any = getServiceClient()
  const { data: profile } = await admin.from('users').select('organization_id, role').eq('id', userId).single()
  if (!profile?.organization_id || !MESSAGING_ADMIN_ROLES.includes(String(profile.role))) {
    return NextResponse.json({ error: 'Insufficient role' }, { status: 403 })
  }
  const orgId = profile.organization_id as string

  const sp = Object.fromEntries(request.nextUrl.searchParams.entries())
  const f = parseHistoryFilters(sp)

  let contactIds: string[] = []
  if (f.q) {
    const { data } = await admin.from('contacts').select('id').eq('organization_id', orgId).ilike('display_name', `%${f.q}%`).limit(50)
    contactIds = (data ?? []).map((c: any) => c.id)
  }

  let query = admin
    .from('messages')
    .select('created_at, contact_id, recipient_e164, status, purpose, segments, charge_amount, failed_reason, body, idempotency_key')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(5000)
  query = applyHistoryFilters(query, f, contactIds)
  const { data: rows, error } = await query
  if (error) return NextResponse.json({ error: 'Could not export' }, { status: 500 })

  const ids = Array.from(new Set((rows ?? []).map((r: any) => r.contact_id).filter(Boolean)))
  const names = new Map<string, string>()
  if (ids.length) {
    const { data: cs } = await admin.from('contacts').select('id, display_name').in('id', ids.slice(0, 1000))
    for (const c of cs ?? []) names.set(c.id, c.display_name ?? '')
  }

  const header = ['Date (UTC)', 'Contact', 'Phone', 'Status', 'Purpose', 'Parts', 'Charged (NGN)', 'Failure reason', 'Message', 'Source']
  const lines = [header.map(csvCell).join(',')]
  for (const r of rows ?? []) {
    lines.push([
      r.created_at, names.get(r.contact_id) ?? '', r.recipient_e164, r.status, r.purpose, r.segments, r.charge_amount, r.failed_reason ?? '', r.body ?? '', String(r.idempotency_key ?? '').startsWith('auto:') ? 'Automatic' : 'Manual',
    ].map(csvCell).join(','))
  }

  return new NextResponse('\uFEFF' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="message-history-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
