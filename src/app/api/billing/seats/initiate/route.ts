export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { initiateFlutterwaveCheckout } from '@/lib/payments/flutterwave'
import { initiatePaystackCheckout } from '@/lib/payments/paystack'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import { refreshUsdPrices } from '@/lib/billing/usdPricing'

type Rpc = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

async function withFxRetry(run: () => Promise<{ data: any; error: { message: string } | null }>) {
  let res = await run()
  if (res.error?.message.includes('fx_unavailable')) {
    try { await refreshUsdPrices() } catch (e) { console.error('[seats] fx refresh failed:', e) }
    res = await run()
  }
  return res
}

export async function POST(req: NextRequest) {
  const { provider, periodKey, seats, expectedAmount } = await req.json().catch(() => ({}))
  if (!['paystack', 'flutterwave'].includes(provider)) return NextResponse.json({ error: 'Invalid payment provider' }, { status: 400 })
  if (typeof periodKey !== 'string' || !periodKey) return NextResponse.json({ error: 'Choose the term first.' }, { status: 400 })
  const seatsReq = seats === undefined || seats === null || seats === '' ? null : Math.floor(Number(seats))
  if (seatsReq !== null && (!Number.isFinite(seatsReq) || seatsReq < 1 || seatsReq > 5000)) {
    return NextResponse.json({ error: 'Enter a valid number of student seats.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const { data: profile } = await supabase.from('users').select('name, email').eq('id', user.id).single()
  const asUser = supabase as unknown as Rpc

  const prev = await withFxRetry(() => asUser.rpc('seat_price_preview', { p_period: periodKey, p_seats: seatsReq }))
  if (prev.error || !prev.data) {
    const unavailable = prev.error?.message.includes('fx_unavailable') ?? false
    return NextResponse.json({ error: unavailable ? 'The exchange rate is unavailable right now. Please try again shortly.' : (prev.error?.message ?? 'Billing is not available') }, { status: unavailable ? 503 : 500 })
  }
  const opts = prev.data
  if (!opts.billing?.ready) return NextResponse.json({ error: opts.billing?.message ?? 'Billing is not available yet.', code: opts.billing?.blocked_reason }, { status: 403 })
  if (!opts.available) return NextResponse.json({ error: opts.message ?? 'Extra student seats are not available right now.' }, { status: 400 })
  if (!opts.billing.gateways?.includes(provider)) return NextResponse.json({ error: 'That payment method is not available for your billing country.' }, { status: 400 })

  const amount = Number(opts.amount)
  const currency = opts.currency as 'NGN' | 'USD'
  if (Number.isFinite(Number(expectedAmount)) && Math.abs(amount - Number(expectedAmount)) > 0.005) {
    return NextResponse.json({ error: 'The amount changed since you reviewed it. Please review it again.', code: 'quote_changed', amount }, { status: 409 })
  }

  const reference = `edux-seats-${user.id}-${Date.now()}`
  const db = hrServiceClient() as unknown as Rpc
  const quote = await withFxRetry(() => db.rpc('create_seat_quote', { p_user: user.id, p_period: periodKey, p_seats: seatsReq, p_reference: reference }))
  if (quote.error || !quote.data) return NextResponse.json({ error: quote.error?.message ?? 'Could not prepare the payment.' }, { status: 500 })
  if (quote.data.currency !== currency || Math.abs(Number(quote.data.amount) - amount) > 0.005) {
    return NextResponse.json({ error: 'The amount changed since you reviewed it. Please review it again.', code: 'quote_changed', amount: Number(quote.data.amount) }, { status: 409 })
  }

  const metadata = {
    type: 'solo_seats', accountId: user.id, periodKey: String(quote.data.period_key),
    platform_key: 'results', expected_amount: amount, expected_currency: currency,
  }
  const input = {
    email: profile?.email ?? user.email ?? '', name: profile?.name ?? 'Account holder', amount, currency, reference,
    redirectUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/billing/verify?provider=${provider}&ref=${reference}`, metadata,
  }
  const result = provider === 'flutterwave' ? await initiateFlutterwaveCheckout(input as any) : await initiatePaystackCheckout(input as any)
  if (!result.success || !result.paymentLink) return NextResponse.json({ error: result.error ?? 'Failed to start checkout' }, { status: 500 })
  return NextResponse.json({ paymentLink: result.paymentLink, amount, currency, seats: quote.data.seats })
}
