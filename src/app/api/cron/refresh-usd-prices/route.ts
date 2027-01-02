import { NextResponse } from 'next/server'
import { refreshUsdPrices } from '@/lib/billing/usdPricing'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function GET(req: Request) {
  const auth = req.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) return new NextResponse(null, { status: 401 })
  try {
    const out = await refreshUsdPrices()
    return NextResponse.json({ ok: true, rate: out.rate, source: out.source, prices: out.pins })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'refresh failed' }, { status: 500 })
  }
}