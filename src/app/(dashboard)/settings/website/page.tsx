// FILE: src/app/(dashboard)/settings/website/page.tsx
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import type { SiteContent } from '@/lib/site/types'
import WebsiteBuilder from './WebsiteBuilder'

export const dynamic = 'force-dynamic'

export default async function WebsiteSettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  const orgId = profile?.organization_id as string | undefined
  if (!orgId) redirect('/dashboard')

  const { data: allowed } = await supabase.rpc('can_manage_website')
  if (!allowed) {
    const t = await getTranslations('website')
    return (
      <div className="card p-6">
        <h1 className="text-xl font-semibold">{t('noAccess.title')}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t('noAccess.text')}</p>
      </div>
    )
  }

  const [siteRes, orgRes, versionsRes, domainRes] = await Promise.all([
    supabase.from('school_sites').select('template_key, draft_content, is_published').eq('organization_id', orgId).maybeSingle(),
    supabase.from('organizations').select('name, school_name, motto, address, contact_email, contact_phone, phone, email, logo_url').eq('id', orgId).single(),
    supabase.from('school_site_versions').select('id, version_no, published_at').eq('organization_id', orgId).order('version_no', { ascending: false }).limit(10),
    supabase.from('organization_domains').select('hostname, is_primary').eq('organization_id', orgId)
      .eq('verification_status', 'verified').not('activated_at', 'is', null).is('deactivated_at', null)
      .order('is_primary', { ascending: false }).limit(1),
  ])

  const org = orgRes.data
  const draft = (siteRes.data?.draft_content ?? {}) as SiteContent
  const initial: SiteContent = {
    ...draft,
    identity: {
      name: org?.school_name ?? org?.name ?? undefined,
      motto: org?.motto ?? undefined,
      address: org?.address ?? undefined,
      phone: org?.phone ?? org?.contact_phone ?? undefined,
      email: org?.email ?? org?.contact_email ?? undefined,
      ...(draft.identity ?? {}),
    },
  }
  const host = domainRes.data?.[0]?.hostname as string | undefined

  return (
    <WebsiteBuilder
      orgId={orgId}
      initialContent={initial}
      templateKey={siteRes.data?.template_key ?? 'modern'}
      isPublished={!!siteRes.data?.is_published}
      versions={(versionsRes.data ?? []) as { id: string; version_no: number; published_at: string }[]}
      siteUrl={host ? `https://${host}` : null}
      orgLogoUrl={org?.logo_url ?? null}
    />
  )
}
