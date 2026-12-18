// src/lib/site/sanitize.ts
// Server-side clean-up of website content before it is stored. Never trust the browser.
import type { SiteContent, SiteImage } from './types'
import { safeColor, safeHttpsUrl } from './types'

const PATH_RE = /^[0-9a-f-]{36}\/[A-Za-z0-9._\/-]{1,200}$/
const SOCIAL_KEYS = ['facebook', 'instagram', 'x', 'youtube', 'whatsapp', 'linkedin'] as const

function str(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined
  const s = v.replace(/\u0000/g, '').trim()
  return s ? s.slice(0, max) : undefined
}

function images(list: unknown, max: number, orgId: string): SiteImage[] {
  if (!Array.isArray(list)) return []
  const out: SiteImage[] = []
  for (const it of list.slice(0, max)) {
    const path = str((it as Record<string, unknown>)?.path, 220)
    if (!path || path.includes('..') || !path.startsWith(`${orgId}/`) || !PATH_RE.test(path)) continue
    out.push({
      path,
      caption: str((it as Record<string, unknown>)?.caption, 200),
      alt: str((it as Record<string, unknown>)?.alt, 200),
    })
  }
  return out
}

export function sanitizeContent(raw: unknown, orgId: string): SiteContent {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>
  const id = (r.identity ?? {}) as Record<string, any>
  const email = str(id.email, 160)
  const phone = str(id.phone, 40)
  const social: Record<string, string> = {}
  for (const k of SOCIAL_KEYS) {
    const u = safeHttpsUrl(typeof id.social?.[k] === 'string' ? id.social[k].trim() : undefined)
    if (u) social[k] = u.slice(0, 300)
  }
  const logoPath = str(id.logoPath, 220)
  const primary = safeColor(id.colors?.primary, '')
  const secondary = safeColor(id.colors?.secondary, '')
  const seoImage = str(r.seo?.imagePath, 220)

  return {
    identity: {
      name: str(id.name, 120),
      motto: str(id.motto, 160),
      logoPath: logoPath && PATH_RE.test(logoPath) && logoPath.startsWith(`${orgId}/`) && !logoPath.includes('..') ? logoPath : undefined,
      address: str(id.address, 300),
      phone: phone && /^[+\d\s()-]{5,40}$/.test(phone) ? phone : undefined,
      email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined,
      colors: primary || secondary ? { primary: primary || undefined, secondary: secondary || undefined } : undefined,
      social: Object.keys(social).length ? social : undefined,
    },
    hero: {
      headline: str(r.hero?.headline, 140),
      subheadline: str(r.hero?.subheadline, 300),
      images: images(r.hero?.images, 6, orgId),
    },
    welcome: {
      title: str(r.welcome?.title, 140),
      body: str(r.welcome?.body, 5000),
      author: str(r.welcome?.author, 120),
      role: str(r.welcome?.role, 120),
    },
    quotation: {
      text: str(r.quotation?.text, 600),
      author: str(r.quotation?.author, 120),
      role: str(r.quotation?.role, 120),
    },
    photos: images(r.photos, 24, orgId),
    seo: {
      title: str(r.seo?.title, 120),
      description: str(r.seo?.description, 300),
      imagePath: seoImage && PATH_RE.test(seoImage) && seoImage.startsWith(`${orgId}/`) ? seoImage : undefined,
      allowIndexing: r.seo?.allowIndexing === false ? false : true,
    },
  }
}
