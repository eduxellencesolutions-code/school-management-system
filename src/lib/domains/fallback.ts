// Edge-safe helper for middleware: asks the database whether a custom-domain host has lapsed
// and, if so, which Eduxellence address to send visitors to. Fails open: any error means no redirect.

const cache = new Map<string, { value: string | null; expires: number }>()
const TTL_MS = 60_000

export function isCustomDomainHost(host: string): boolean {
  if (!host || !host.includes('.')) return false
  if (host === 'localhost' || host.endsWith('.localhost')) return false
  if (host.endsWith('.vercel.app')) return false
  if (host === 'eduxellence.org' || host.endsWith('.eduxellence.org')) return false
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false
  return true
}

export async function getCustomDomainFallback(host: string): Promise<string | null> {
  const hit = cache.get(host)
  if (hit && hit.expires > Date.now()) return hit.value

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return null

  try {
    const res = await fetch(`${url}/rest/v1/rpc/get_custom_domain_fallback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` },
      body: JSON.stringify({ p_hostname: host }),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const raw = await res.json()
    const value =
      typeof raw === 'string' && /^[a-z0-9.-]+$/.test(raw) && (raw.endsWith('.eduxellence.org')) ? raw : null

    if (cache.size > 500) cache.clear()
    cache.set(host, { value, expires: Date.now() + TTL_MS })
    return value
  } catch {
    return null
  }
}
