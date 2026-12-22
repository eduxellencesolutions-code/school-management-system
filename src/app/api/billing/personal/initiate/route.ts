export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { initiateFlutterwaveCheckout } from '@/lib/payments/flutterwave'
import { initiatePaystackCheckout } from '@/lib/payments/paystack'
import type { PersonalCheckoutMetadata } from '@/lib/payments/types'
import { createUsdQuote } from '@/lib/billing/usdQuote'

type Loose = {
  from: (t: string) => any
  rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }>
}

export async function POST(req: NextRequest) {
  const { periodKey, provider, expectedAmount } = await req.json().catch(() => ({}))
  if (typeof periodKey !== 'string' || !periodKey) return NextResponse.json({ error: 'Choose the term or semester to pay for.' }, { status: 400 })
  if (!['paystack', 'flutterwave'].includes(provider)) return NextResponse.json({ error: 'Invalid payment provider' }, { status: 400 })

  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const c = supabase as unknown as Loose

  const { data: profile } = await c.from('users').select('name, email, role').eq('id', user.id).single()
  const product = profile?.role === 'solo_lecturer' ? 'solo_lecturer_term' : profile?.role === 'student' ? 'student_semester' : null
  if (!product) return NextResponse.json({ error: 'This account type does not use personal payments.' }, { status: 403 })

  const { data: opts, error } = await c.rpc('get_personal_price_options')
  if (error || !opts) return NextResponse.json({ error: error?.message ?? 'Billing is not available' }, { status: 500 })
  if (!opts.billing?.ready) return NextResponse.json({ error: opts.billing?.message ?? 'Billing is not available yet.', code: opts.billing?.blocked_reason }, { status: 403 })
  if (!opts.available) return NextResponse.json({ error: opts.message ?? 'Online payment is not available for this product yet.' }, { status: 400 })
  if (!opts.billing.gateways?.includes(provider)) return NextResponse.json({ error: 'That payment method is not available for your billing country.' }, { status: 400 })

  const amount = Number(opts.price.charge)
  const currency = opts.currency as 'NGN' | 'USD'
  if (Number.isFinite(Number(expectedAmount)) && Math.abs(amount - Number(expectedAmount)) > 0.005) {
    return NextResponse.json({ error: 'The amount changed since you reviewed it. Please review it again.', code: 'quote_changed', amount }, { status: 409 })
  }

  const { data: valid } = await c.rpc('personal_period_valid', { p_product: product, p_period: periodKey })
  if (!valid) return NextResponse.json({ error: 'That term or semester could not be found.' }, { status: 400 })
  const { data: st } = await c.rpc('personal_entitlement_status', { p_product: product, p_period: periodKey })
  if (st?.entitled) return NextResponse.json({ error: 'This period is already paid for.', code: 'already_paid' }, { status: 409 })

  const reference = `edux-personal-${user.id}-${Date.now()}`
  const quote = await createUsdQuote(user.id, product, periodKey, reference)
  if (!quote.ok) return NextResponse.json({ error: quote.error }, { status: quote.status })
  if (quote.currency !== currency || Math.abs(quote.amount - amount) > 0.005) {
    return NextResponse.json({ error: 'The amount changed since you reviewed it. Please review it again.', code: 'quote_changed', amount: quote.amount }, { status: 409 })
  }
  const metadata: PersonalCheckoutMetadata = {
    type: 'personal_period', accountId: user.id, product, periodKey,
    platform_key: 'results', expected_amount: amount, expected_currency: currency,
  }
  const input = {
    email: profile?.email ?? user.email ?? '', name: profile?.name ?? 'Account holder', amount, currency, reference,
    redirectUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/billing/verify?provider=${provider}&ref=${reference}`, metadata,
  }
  const result = provider === 'flutterwave' ? await initiateFlutterwaveCheckout(input as any) : await initiatePaystackCheckout(input as any)
  if (!result.success || !result.paymentLink) return NextResponse.json({ error: result.error ?? 'Failed to start checkout' }, { status: 500 })
  return NextResponse.json({ paymentLink: result.paymentLink, amount, currency })
}