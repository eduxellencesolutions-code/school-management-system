import { NextRequest, NextResponse } from 'next/server'
import { schoolContext } from '@/lib/billing/schoolContext'
import { getPaidAccess } from '@/lib/billing/paidAccess'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const ctx = await schoolContext(request)
  if (ctx instanceof NextResponse) return ctx
  try {
    return NextResponse.json({ paid_access: await getPaidAccess(ctx.admin, ctx.orgId) })
  } catch (e) {
    console.error('[payment-state] failed:', e)
    return NextResponse.json({ paid_access: null })
  }
}