import { createClient } from '@/lib/supabase/server'
import { getPortalContext } from '@/lib/domains/portalContext'
import { getPublicSite } from '@/lib/site/getPublicSite'
import { safeColor, siteMediaUrl } from '@/lib/site/types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type TeamCardData = {
  id: string; name: string; designation: string; summary?: string | null; featured?: boolean; category?: string | null; category_id?: string | null; unit?: string | null
  qualifications?: string | null; years_experience?: number | null; biography?: string | null; email?: string | null; phone?: string | null; extension?: string | null
  whatsapp?: string | null; location?: string | null; office_hours?: string | null; has_photo: boolean; also?: string[]
}
export type Branding = { name: string; motto: string | null; primary: string; secondary: string; logo: string | null; phone: string | null; email: string | null }
export type TeamResult =
  | { state: 'off' }
  | { state: 'restricted'; heading: string }
  | { state: 'ok'; level: number; heading: string; intro: string | null; allowIndexing: boolean; categories: { id: string; name: string }[]; units: { id: string; name: string }[]; profiles: TeamCardData[]; branding: Branding }

export async function loadTeam(opts: { q?: string; category?: string; unit?: string; profile?: string; orgId?: string }): Promise<TeamResult> {
  const portal = await getPortalContext()
  const orgId = opts.orgId && UUID.test(opts.orgId) ? opts.orgId : portal.organizationId
  if (!orgId) return { state: 'off' }
  const supabase = await createClient()
  const { data } = await (supabase as any).rpc('school_staff_public', {
    p_org: orgId, p_search: opts.q?.trim() || null,
    p_category: opts.category && UUID.test(opts.category) ? opts.category : null,
    p_unit: opts.unit && UUID.test(opts.unit) ? opts.unit : null,
    p_profile: opts.profile && UUID.test(opts.profile) ? opts.profile : null,
  })
  if (!data?.enabled) return { state: 'off' }
  if (data.restricted) return { state: 'restricted', heading: String(data.heading ?? 'Meet Our School Team') }
  const site = await getPublicSite().catch(() => null)
  const id = site?.content.identity
  const branding: Branding = {
    name: id?.name?.trim() || data.org?.name || 'Our school', motto: id?.motto?.trim() || data.org?.motto || null,
    primary: safeColor(id?.colors?.primary, '#1d4ed8'), secondary: safeColor(id?.colors?.secondary, '#0f172a'),
    logo: siteMediaUrl(id?.logoPath) ?? site?.org.logo_url ?? data.org?.logo_url ?? null,
    phone: data.settings?.office_phone || id?.phone || null, email: data.settings?.office_email || id?.email || null,
  }
  return {
    state: 'ok', level: Number(data.level ?? 0), heading: String(data.settings?.heading ?? 'Meet Our School Team'), intro: data.settings?.intro ?? null,
    allowIndexing: !!data.settings?.allow_indexing, categories: data.categories ?? [], units: data.units ?? [], profiles: data.profiles ?? [], branding,
  }
}

export type TeamTeaser = { heading: string; nav: boolean; featured: TeamCardData[] }

// Used by the school homepage: the menu link and the featured people. Returns null when the directory is off or not open to this visitor.
export async function loadTeamTeaser(): Promise<TeamTeaser | null> {
  const portal = await getPortalContext()
  const orgId = portal.organizationId
  if (!orgId) return null
  const supabase = await createClient()
  const { data } = await (supabase as any).rpc('school_staff_public', { p_org: orgId })
  if (!data?.enabled || data.restricted) return null
  const s = data.settings ?? {}
  const nav = s.show_in_nav !== false
  const featured: TeamCardData[] = s.show_featured_home === false ? [] : ((data.profiles ?? []) as TeamCardData[]).filter((p) => p.featured).slice(0, 4)
  if (!nav && featured.length === 0) return null
  return { heading: String(s.heading ?? 'Meet Our School Team'), nav, featured }
}