import { InitiateCheckoutInput, InitiateCheckoutResult, VerifyTransactionResult, AnyCheckoutMetadata } from './types'

const FLW_BASE = 'https://api.flutterwave.com/v3'

export async function initiateFlutterwaveCheckout(input: InitiateCheckoutInput): Promise<InitiateCheckoutResult> {
  try {
    // Build description based on metadata type
    let description: string
    if (input.metadata.type === 'founding_500') {
      description = 'Founding 500 Enrollment'
    } else if (input.metadata.type === 'tertiary_subscription') {
      description = input.metadata.quoteKind === 'founding_conversion'
        ? 'Founding 50 conversion fee'
        : `Tertiary: ${input.metadata.tierKey} (${input.metadata.billingCycle})`
    } else if (input.metadata.type === 'k12_subscription') {
      description = `${input.metadata.planKey} (${input.metadata.billingCycle})`
    } else if (input.metadata.type === 'gateway_test') {
      description = 'Gateway verification test'
    } else if (input.metadata.type === 'centre_subscription') {
      description = `${input.metadata.planKey} (${input.metadata.billingCycle})`
    } else if (input.metadata.type === 'topup_subscription') {
      description = `Top-up to ${input.metadata.planKey}`
    } else {
      description = input.metadata.type === 'personal_period' ? 'Eduxellence Results report access' : `${input.metadata.plan} (${input.metadata.cycle})`
    }

    const response = await fetch(`${FLW_BASE}/payments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        tx_ref: input.reference,
        amount: input.amount,
        currency: input.currency,
        redirect_url: input.redirectUrl,
        customer: { email: input.email, name: input.name },
        customizations: { title: 'Eduxellence', description },
        meta: input.metadata,
      }),
    })

    const json = await response.json()

    if (json.status !== 'success' || !json.data?.link) {
      console.error('Flutterwave initiate error:', json)
      return { success: false, error: json.message ?? 'Failed to initiate Flutterwave checkout' }
    }

    return { success: true, paymentLink: json.data.link }
  } catch (err: any) {
    console.error('Flutterwave initiate error:', err)
    return { success: false, error: 'Failed to initiate Flutterwave checkout' }
  }
}

export async function verifyFlutterwaveTransaction(transactionId: string): Promise<VerifyTransactionResult> {
  try {
    const response = await fetch(`${FLW_BASE}/transactions/${transactionId}/verify`, {
      headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` },
    })
    const json = await response.json()

    if (json.status !== 'success' || json.data?.status !== 'successful') {
      return { success: true, status: 'failed' }
    }

    const countryToken = String(json.data.card?.country ?? '').trim().split(/\s+/).pop() ?? ''

    return {
      success: true,
      status: 'successful',
      amount: json.data.amount,
      currency: json.data.currency,
      metadata: json.data.meta as AnyCheckoutMetadata,
      reference: String(json.data.id),   // ✅ NEW — canonical, matches what the webhook itself sees
      payerCountry: /^[A-Za-z]{2}$/.test(countryToken) ? countryToken.toUpperCase() : undefined,
    }
  } catch (err: any) {
    console.error('Flutterwave verify error:', err)
    return { success: false, status: 'failed', error: 'Verification failed' }
  }
}