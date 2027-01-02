import { hasActiveResultAccess } from '@/lib/billing/engine'

export async function getPaidAccess(admin: any, orgId: string) {
  if (!(await hasActiveResultAccess(orgId))) return null
  const { data } = await admin
    .from('subscription_invoices')
    .select('paid_at, access_until')
    .eq('organization_id', orgId)
    .eq('billing_status', 'paid')
    .order('paid_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return {
    paid_at: (data?.paid_at as string | null) ?? null,
    access_until: (data?.access_until as string | null) ?? null,
  }
}