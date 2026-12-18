// src/lib/site/types.ts
export interface SiteImage { path: string; caption?: string; alt?: string }

export interface SiteContent {
  identity?: {
    name?: string
    motto?: string
    logoPath?: string
    address?: string
    phone?: string
    email?: string
    colors?: { primary?: string; secondary?: string }
    social?: Partial<Record<'facebook' | 'instagram' | 'x' | 'youtube' | 'whatsapp' | 'linkedin', string>>
  }
  hero?: { headline?: string; subheadline?: string; images?: SiteImage[] }
  welcome?: { title?: string; body?: string; author?: string; role?: string }
  quotation?: { text?: string; author?: string; role?: string }
  photos?: SiteImage[]
  seo?: { title?: string; description?: string; imagePath?: string; allowIndexing?: boolean }
}

export interface PublicSite {
  template_key: string
  content: SiteContent
  published_at: string
  white_label: boolean
  org: { name: string; logo_url: string | null; motto: string | null }
}

const PATH_RE = /^[0-9a-f-]{36}\/[A-Za-z0-9._\/-]{1,200}$/

export function siteMediaUrl(path: string | undefined | null): string | null {
  if (!path || !PATH_RE.test(path) || path.includes('..')) return null
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!base) return null
  return `${base}/storage/v1/object/public/site-media/${path}`
}

export function safeColor(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback
}

export function safeHttpsUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const u = new URL(value)
    return u.protocol === 'https:' ? u.toString() : null
  } catch {
    return null
  }
}
