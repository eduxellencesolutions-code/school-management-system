import { messagingAdminClient } from '@/lib/messaging/admin'

// Latest USD -> NGN rate from the stored FX snapshots. Returns null if none is fresh.
export async function getUsdToNgn(): Promise<number | null> {
  try {
    const { data } = await messagingAdminClient().rpc('get_latest_fx_rate', {
      p_base_currency: 'USD',
      p_quote_currency: 'NGN',
      p_max_age_minutes: 1440,
    })
    const row: any = Array.isArray(data) ? data[0] : data
    const raw =
      typeof row === 'number' || typeof row === 'string'
        ? row
        : row?.rate ?? row?.fx_rate ?? row?.mid_rate ?? row?.get_latest_fx_rate
    const value = Number(raw)
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}
