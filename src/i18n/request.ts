import { getRequestConfig } from 'next-intl/server'
import { cookies } from 'next/headers'
import { getPortalContext } from '@/lib/domains/portalContext'

const ALL_LOCALES = ['en', 'fr', 'es']

export default getRequestConfig(async () => {
  const portal = await getPortalContext()

  // Platform hosts offer every language. Institution domains respect the
  // list configured for that institution (limited to languages we ship).
  const fromPortal = (portal.supportedLocales ?? []).filter((l) => ALL_LOCALES.includes(l))
  const supported = portal.isPlatformHost || fromPortal.length === 0 ? ALL_LOCALES : fromPortal

  const fromCookie = (await cookies()).get('NEXT_LOCALE')?.value
  const locale =
    fromCookie && supported.includes(fromCookie) ? fromCookie
    : portal.defaultLocale && supported.includes(portal.defaultLocale) ? portal.defaultLocale
    : 'en'

  const base = (await import(`../../messages/${locale}.json`)).default
  const personal = (await import(`../../messages/personal/${locale}.json`)).default
  let setupFlow: Record<string, unknown> = {}
  try { setupFlow = (await import(`../../messages/setupFlow/${locale}.json`)).default } catch {}
  return { locale, messages: { ...base, personal, setupFlow } }
})