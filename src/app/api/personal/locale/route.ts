import { NextRequest, NextResponse } from 'next/server'

const ALLOWED = ['en', 'fr', 'es']

export async function GET(req: NextRequest) {
  const l = req.nextUrl.searchParams.get('l') ?? 'en'
  const rawNext = req.nextUrl.searchParams.get('next') ?? '/'
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'
  const res = NextResponse.redirect(new URL(next, req.url), 303)
  if (ALLOWED.includes(l)) res.cookies.set('NEXT_LOCALE', l, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
  return res
}