import { hrServiceClient } from '@/lib/hr/serviceClient'
import { refreshUsdPrices } from '@/lib/billing/usdPricing'

type Rpc = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

export type UsdQuote =
  | { ok: true; amount: number; currency: 'NGN' | 'USD' }
  | { ok: false; status: number; error: string }

// Freezes the amount, currency and exchange rate for one checkout. The payment is later confirmed against this quote.
export async function createUsdQuote(userId: string, product: string, period: string, reference: string): Promise<UsdQuote> {
  const db = hrServiceClient() as unknown as Rpc
  const args = { p_user: userId, p_product: product, p_period: period, p_reference: reference }
  let res = await db.rpc('create_usd_quote', args)
  if (res.error?.message.includes('fx_unavailable')) {
    try { await refreshUsdPrices() } catch (e) { console.error('[usd-pricing] refresh failed:', e) }
    res = await db.rpc('create_usd_quote', { ...args, p_reference: reference })
  }
  if (res.error || !res.data) {
    const unavailable = res.error?.message.includes('fx_unavailable') ?? false
    return { ok: false, status: unavailable ? 503 : 500, error: unavailable ? 'The exchange rate is unavailable right now. Please try again shortly.' : (res.error?.message ?? 'Could not prepare the payment.') }
  }
  return { ok: true, amount: Number(res.data.amount), currency: res.data.currency as 'NGN' | 'USD' }
}