import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export function clientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for')
  return (xff?.split(',')[0] ?? request.headers.get('x-real-ip') ?? 'unknown').trim()
}

// Fails open if the limiter itself errors, so an outage never locks real users out.
export async function rateLimit(request: Request, name: string, max: number, windowSeconds: number) {
  const key = `${name}:${clientIp(request)}`
  try {
    const admin = createAdminClient()
    const { data, error } = await (admin as any).rpc('check_rate_limit', {
      p_key: key, p_max: max, p_window_seconds: windowSeconds,
    })
    if (!error && data === false) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { error: 'Too many attempts. Please wait a few minutes and try again.' },
          { status: 429, headers: { 'Retry-After': String(windowSeconds) } },
        ),
      }
    }
  } catch {}
  return { ok: true as const }
}