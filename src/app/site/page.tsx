// src/app/site/page.tsx
// Internal route. The middleware rewrites "/" on a school hostname to here.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getPublicSite } from '@/lib/site/getPublicSite'
import { getPortalContext } from '@/lib/domains/portalContext'
import { siteMediaUrl } from '@/lib/site/types'
import SchoolSite from '@/components/site/SchoolSite'
import { loadTeamTeaser } from '@/lib/site/team'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSite()
  if (!site) return { robots: { index: false, follow: false } }
  const c = site.content
  const name = c.identity?.name?.trim() || site.org.name
  const motto = c.identity?.motto?.trim() || site.org.motto || ''
  const title = c.seo?.title?.trim() || (motto ? `${name} | ${motto}` : name)
  const description = c.seo?.description?.trim() || c.welcome?.body?.trim().slice(0, 160) || undefined
  const image = siteMediaUrl(c.seo?.imagePath) ?? siteMediaUrl(c.hero?.images?.[0]?.path)
  const index = c.seo?.allowIndexing !== false
  return {
    title,
    description,
    robots: { index, follow: index },
    openGraph: { title, description, siteName: name, type: 'website', images: image ? [image] : undefined },
  }
}

export default async function SitePage() {
  const site = await getPublicSite()
  if (site) {
    const team = await loadTeamTeaser().catch(() => null)
    return <SchoolSite site={site} team={team} />
  }

  const portal = await getPortalContext()
  if (portal.isPlatformHost) redirect('/')
  if (portal.organizationId) redirect('/login')
  redirect('https://results.eduxellence.org')
}
