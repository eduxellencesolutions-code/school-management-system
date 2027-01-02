export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { hrServiceClient } from '@/lib/hr/serviceClient'
import { initiateFlutterwaveCheckout } from '@/lib/payments/flutterwave'
import { initiatePaystackCheckout } from '@/lib/payments/paystack'

type Rpc = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

export async function POST(req: NextRequest) {
  const { amount, gateway } = await req.json().catch(() => ({}))
  if (!['paystack', 'flutterwave'].includes(gateway)) return NextResponse.json({ error: 'Invalid payment provider' }, { status: 400 })
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const c = supabase as unknown as { from: (t: string) => any }
  const { data: profile } = await c.from('users').select('role, name, email').eq('id', user.id).maybeSingle()
  if (profile?.role !== 'solo_lecturer') return NextResponse.json({ error: 'Text messaging is available to Solo Lecturer accounts.' }, { status: 403 })

  const db = hrServiceClient() as unknown as Rpc
  const { data, error } = await db.rpc('create_wallet_topup_owner', { p_user: user.id, p_amount: Number(amount) })
  if (error || !data?.ok) {
    const msg = data?.error === 'amount_out_of_range' ? 'Choose an amount between 1,000 and 500,000 naira.' : (error?.message ?? 'Could not start the top-up.')
    return NextResponse.json({ error: msg }, { status: 400 })
  }
  const input = {
    email: profile?.email ?? user.email ?? '', name: profile?.name ?? 'Lecturer', amount: Number(data.amount), currency: 'NGN' as const,
    reference: String(data.reference), redirectUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/solo-lecturer/sms?topup=1`,
    metadata: { type: 'wallet_topup', platform_key: 'results', expected_amount: Number(data.amount), expected_currency: 'NGN' },
  }
  const result = gateway === 'flutterwave' ? await initiateFlutterwaveCheckout(input as any) : await initiatePaystackCheckout(input as any)
  if (!result.success || !result.paymentLink) return NextResponse.json({ error: result.error ?? 'Failed to start checkout' }, { status: 500 })
  return NextResponse.json({ checkout_url: result.paymentLink })
}