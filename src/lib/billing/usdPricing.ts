import { createClient } from '@supabase/supabase-js'

function service() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// Refreshes the stored USD to NGN rate (same provider and settings as the school billing code) and re-prices every
// dollar-denominated individual product in naira. Each price is stored with the rate that produced it.
export async function refreshUsdPrices(): Promise<{ rate: number; source: string; pins: unknown }> {
  const db = service()
  const { data: cfg } = await db.from('pricing_config').select('key, value').in('key', ['fx_refresh_minutes', 'fx_source'])
  const refreshMinutes = Number(cfg?.find((c) => c.key === 'fx_refresh_minutes')?.value ?? 60) || 60
  const source = String(cfg?.find((c) => c.key === 'fx_source')?.value ?? 'open.er-api.com')

  const { data: latest } = await db.from('fx_rates').select('rate, source, retrieved_at')
    .eq('base_currency', 'USD').eq('quote_currency', 'NGN')
    .order('retrieved_at', { ascending: false }).limit(1).maybeSingle()

  let rate = latest ? Number(latest.rate) : 0
  let usedSource = String(latest?.source ?? '')
  let retrievedAt = String(latest?.retrieved_at ?? new Date().toISOString())
  const fresh = latest && Date.now() - new Date(latest.retrieved_at).getTime() < refreshMinutes * 60_000

  if (!fresh && source === 'open.er-api.com') {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' })
    if (!res.ok) throw new Error(`FX provider returned ${res.status}`)
    const json = await res.json()
    const next = Number(json?.rates?.NGN)
    if (json?.result !== 'success' || !Number.isFinite(next) || next <= 0) throw new Error('FX provider has no valid rate for NGN')
    retrievedAt = new Date().toISOString()
    const { error } = await db.from('fx_rates').insert({
      base_currency: 'USD', quote_currency: 'NGN', rate: next, source: 'open.er-api.com',
      source_timestamp: json.time_last_update_unix ? new Date(json.time_last_update_unix * 1000).toISOString() : null,
      retrieved_at: retrievedAt,
    })
    if (error) throw new Error(`Could not store FX rate: ${error.message}`)
    rate = next
    usedSource = 'open.er-api.com'
  }
  if (!(rate > 0)) throw new Error('No USD to NGN exchange rate is available.')

  const { data, error } = await db.rpc('repin_usd_prices', { p_rate: rate, p_source: usedSource, p_ts: retrievedAt })
  if (error) throw new Error(`repin_usd_prices failed: ${error.message}`)
  return { rate, source: usedSource, pins: data }
}