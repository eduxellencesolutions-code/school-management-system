import { getServiceClient } from '@/lib/auth/requestUser'

export const WALLET_TOPUP_PREFIX = 'WTU-'

export function isWalletTopupReference(reference: unknown): reference is string {
  return typeof reference === 'string' && reference.startsWith(WALLET_TOPUP_PREFIX)
}

export interface TopupConfirmation {
  ok: boolean
  duplicate?: boolean
  error?: string
  balance?: number
}

export async function confirmWalletTopup(args: {
  reference: string
  gateway: 'paystack' | 'flutterwave'
  gatewayRef: string
  amount: number
  currency: string
}): Promise<TopupConfirmation> {
  const admin: any = getServiceClient()
  const { data, error } = await admin.rpc('confirm_wallet_topup', {
    p_reference: args.reference,
    p_gateway: args.gateway,
    p_gateway_ref: args.gatewayRef,
    p_amount: args.amount,
    p_currency: args.currency,
  })
  if (error) throw new Error(`confirm_wallet_topup failed: ${error.message}`)
  return (data ?? { ok: false, error: 'no_response' }) as TopupConfirmation
}
