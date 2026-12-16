import { NextRequest, NextResponse } from 'next/server'
import { getRequestUserId, getServiceClient } from '@/lib/auth/requestUser'
import { paystackInitialize } from '@/lib/billing/paystack'
import { flutterwaveInitialize } from '@/lib/billing/flutterwave'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const TOPUP_ROLES = ['proprietor', 'admin', 'school_admin', 'principal']

export async function POST(request: NextRequest) {
  const userId = await getRequestUserId(request)
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin: any = getServiceClient()
  const { data: profile } = await admin
    .from('users')
    .select('id, organization_id, role, email')
    .eq('id', userId)
    .single()

  if (!profile?.organization_id) return NextResponse.json({ error: 'User not linked to an organization' }, { status: 400 })
  if (!TOPUP_ROLES.includes(String(profile.role))) return NextResponse.json({ error: 'Insufficient role' }, { status: 403 })
  if (!profile.email) return NextResponse.json({ error: 'Your account has no email address for the payment receipt' }, { status: 400 })

  let body: { amount?: number; gateway?: string } = {}
  try { body = await request.json() } catch {}
  const amount = Number(body.amount)
  if (!Number.isFinite(amount)) return NextResponse.json({ error: 'Enter an amount' }, { status: 400 })
  const gateway: 'paystack' | 'flutterwave' = body.gateway === 'flutterwave' ? 'flutterwave' : 'paystack'

  const base = process.env.NEXT_PUBLIC_APP_URL
  if (!base) {
    console.error('[wallet top-up] NEXT_PUBLIC_APP_URL is not set')
    return NextResponse.json({ error: 'Payments are not configured yet' }, { status: 500 })
  }

  const { data: created, error: createErr } = await admin.rpc('create_wallet_topup', {
    p_org: profile.organization_id,
    p_user: profile.id,
    p_amount: amount,
    p_currency: 'NGN',
  })
  if (createErr) {
    console.error('[wallet top-up] create failed:', createErr.message)
    return NextResponse.json({ error: 'Could not start the top-up' }, { status: 500 })
  }
  if (!created?.ok) {
    const message = created?.error === 'amount_out_of_range'
      ? 'Top-ups must be between ₦1,000 and ₦500,000.'
      : 'This top-up cannot be created.'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  const reference: string = created.reference
  const returnUrl = `${base}/messaging/wallet?topup=${reference}`
  const meta = { kind: 'wallet_topup', organization_id: profile.organization_id }

  try {
    let checkoutUrl: string
    if (gateway === 'paystack') {
      const init = await paystackInitialize({
        email: profile.email,
        amountKobo: Math.round(amount * 100),
        currency: 'NGN',
        reference,
        callbackUrl: returnUrl,
        metadata: meta,
      })
      checkoutUrl = init.authorization_url
    } else {
      const init = await flutterwaveInitialize({
        txRef: reference,
        amount,
        currency: 'NGN',
        redirectUrl: returnUrl,
        customer: { email: profile.email },
        meta,
      })
      checkoutUrl = init.link
    }
    await admin.from('wallet_topups').update({ gateway }).eq('id', created.topup_id)
    return NextResponse.json({ checkout_url: checkoutUrl, reference, amount, currency: 'NGN', gateway })
  } catch (error) {
    console.error('[wallet top-up] checkout failed:', String(error))
    await admin
      .from('wallet_topups')
      .update({ status: 'failed', review_note: 'Checkout could not be started' })
      .eq('id', created.topup_id)
    return NextResponse.json({ error: 'Could not open the payment page. Please try again.' }, { status: 502 })
  }
}
