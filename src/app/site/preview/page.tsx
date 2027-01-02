// src/app/site/preview/page.tsx
// Private preview of the SAVED DRAFT. Shown inside the builder; requires a signed-in website manager.
import { getTranslations as getSeoTx } from 'next-intl/server'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import SchoolSite from '@/components/site/SchoolSite'
import type { PublicSite, SiteContent } from '@/lib/site/types'

export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const tx = await getSeoTx('auto.seo')
  return { title: tx('sitePreviewTitle'), robots: { index: false, follow: false } }
}

export default async function SitePreviewPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: allowed } = await supabase.rpc('can_manage_website')
  if (!allowed) redirect('/dashboard')
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  const orgId = profile?.organization_id as string | undefined
  if (!orgId) redirect('/dashboard')

  const [siteRes, orgRes] = await Promise.all([
    supabase.from('school_sites').select('template_key, draft_content').eq('organization_id', orgId).maybeSingle(),
    supabase.from('organizations').select('name, motto, logo_url').eq('id', orgId).single(),
  ])

  const site: PublicSite = {
    template_key: siteRes.data?.template_key ?? 'modern',
    content: (siteRes.data?.draft_content ?? {}) as SiteContent,
    published_at: new Date().toISOString(),
    white_label: false,
    org: { name: orgRes.data?.name ?? 'Your school', logo_url: orgRes.data?.logo_url ?? null, motto: orgRes.data?.motto ?? null },
  }
  return <SchoolSite site={site} preview />
}
