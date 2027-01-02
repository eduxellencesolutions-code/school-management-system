import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getServiceClient } from '@/lib/auth/requestUser'
import { chooseGateway } from '@/lib/billing/engine'
import { ensureFreshFx } from '@/lib/billing/fx'
import { createPolarCheckout } from '@/lib/billing/polar'
import { paystackInitialize } from '@/lib/billing/paystack'
import { flutterwaveInitialize } from '@/lib/billing/flutterwave'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Gateway = 'paystack' | 'flutterwave' | 'polar'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = getServiceClient()
  const { data: profile } = await admin.from('users').select('id, organization_id, email').eq('id', user.id).single()
  if (!profile?.organization_id) return NextResponse.json({ error: 'User not linked to organization' }, { status: 400 })
  const orgId: string = profile.organization_id

  let body: { group_ids?: unknown; preferredGateway?: Gateway } = {}
  try { body = await request.json() } catch {}
  const ids = Array.isArray(body.group_ids) ? (body.group_ids as unknown[]).filter((x): x is string => typeof x === 'string') : []
  if (ids.length === 0) return NextResponse.json({ error: 'Select at least one class' }, { status: 400 })

  const { data: billingProfile } = await admin
    .from('school_billing_profile')
    .select('billing_country, billing_currency, market_tier')
    .eq('organization_id', orgId)
    .single()
  if (!billingProfile) return NextResponse.json({ error: 'Billing profile not configured' }, { status: 400 })

  await ensureFreshFx(orgId).catch((e) => console.error('[fx] refresh failed:', e))

  const { data, error } = await supabase.rpc('create_class_payment_quote', { p_org: orgId, p_group_ids: ids })
  if (error) {
    const friendly = error.code === 'P0001'
    if (!friendly) console.error('[class-billing] create_class_payment_quote failed:', error.message)
    return NextResponse.json(
      { error: friendly ? error.message : 'Could not create the invoice. Please try again.' },
      { status: friendly ? 409 : error.code === '42501' ? 403 : 500 },
    )
  }
  const q = data as any
  if (!q?.requires_payment) {
    return NextResponse.json({ requires_payment: false, quote_id: q?.quote_id, message: q?.message })
  }

  const invoiceNumber: string = q.invoice_number
  const invoiceId: string = q.invoice_id
  const localAmount = Number(q.local_due)
  const localCurrency: string = q.currency
  const totalUsd = Number(q.due_usd)
  const reference = q.reused ? `${invoiceNumber}-${Date.now().toString(36)}` : invoiceNumber

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  if (!appUrl) {
    console.error('[class-billing] NEXT_PUBLIC_APP_URL is not set')
    return NextResponse.json({ error: 'Payments are not configured yet' }, { status: 500 })
  }
  const returnUrl = `${appUrl}/reports/requests?invoice=${invoiceNumber}`

  let gateway: Gateway
  if (body.preferredGateway && ['paystack', 'flutterwave', 'polar'].includes(body.preferredGateway)) {
    gateway = body.preferredGateway
  } else {
    const routed = await chooseGateway(billingProfile.billing_country, billingProfile.billing_currency, 'card')
    if (!routed) return NextResponse.json({ error: 'No gateway available' }, { status: 400 })
    gateway = routed.gateway
  }

  const summary = {
    requires_payment: true,
    invoice_number: invoiceNumber,
    invoice_id: invoiceId,
    amount_usd: totalUsd,
    local_amount: localAmount,
    local_currency: localCurrency,
    valid_until: q.validity_until,
    gateway,
  }

  try {
    if (gateway === 'paystack') {
      const init = await paystackInitialize({
        email: profile.email,
        amountKobo: Math.round(localAmount * 100),
        currency: localCurrency as 'NGN' | 'GHS' | 'ZAR' | 'USD',
        reference,
        callbackUrl: returnUrl,
        metadata: { invoice_id: invoiceId, organization_id: orgId, kind: 'class_result' },
      })
      await admin.from('subscription_invoices').update({ gateway: 'paystack', gateway_reference: init.reference }).eq('id', invoiceId)
      return NextResponse.json({ checkout_url: init.authorization_url, reference: init.reference, ...summary })
    }

    if (gateway === 'flutterwave') {
      const init = await flutterwaveInitialize({
        txRef: reference,
        redirectUrl: returnUrl,
        amount: localAmount,
        currency: localCurrency as 'NGN' | 'KES' | 'GHS' | 'ZAR' | 'USD',
        customer: { email: profile.email },
        meta: { invoice_id: invoiceId, organization_id: orgId, kind: 'class_result' },
      })
      await admin.from('subscription_invoices').update({ gateway: 'flutterwave', gateway_reference: reference }).eq('id', invoiceId)
      return NextResponse.json({ checkout_url: init.link, ...summary })
    }

    const isStandardNG = billingProfile.market_tier === 'standard_african' && billingProfile.billing_country === 'NG'
    const { data: row } = await admin
      .from('gateway_routing')
      .select('metadata')
      .eq('gateway', 'polar')
      .eq('country_code', isStandardNG ? 'NG' : '*')
      .eq('currency', 'USD')
      .eq('payment_method', 'card')
      .eq('is_active', true)
      .maybeSingle()
    const productId = (row?.metadata as { polar_product_id?: string } | null)?.polar_product_id
    if (!productId) return NextResponse.json({ error: 'Polar product ID not configured' }, { status: 500 })

    const checkout = await createPolarCheckout({
      productId,
      amountUsdCents: Math.round(totalUsd * 100),
      organizationId: orgId,
      successUrl: `${appUrl}/reports/requests?checkout_id={CHECKOUT_ID}&invoice=${invoiceNumber}`,
      metadata: { invoice_number: invoiceNumber, invoice_id: invoiceId, organization_id: orgId, kind: 'class_result' },
    })
    await admin
      .from('subscription_invoices')
      .update({ gateway: 'polar', gateway_metadata: { polar_checkout_id: checkout.id, polar_product_id: productId } })
      .eq('id', invoiceId)
    return NextResponse.json({ checkout_url: checkout.url, checkout_id: checkout.id, ...summary })
  } catch (err) {
    console.error('[class-billing] checkout failed:', String(err))
    return NextResponse.json({ error: 'Could not open the payment page. Please try again.' }, { status: 502 })
  }
}