import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import InstitutionSettings from '@/components/settings/InstitutionSettings'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function SchoolProfilePage() {
  const t = await getTranslations('schoolProfilePage')
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id, role').eq('id', user.id).single()
  if (!profile?.organization_id) redirect('/settings')
  if (profile.role !== 'admin' && profile.role !== 'school_admin') redirect('/settings')
  const { data: org } = await supabase.from('organizations').select('*').eq('id', profile.organization_id).single()
  if (!org) redirect('/settings')
  const heading = org.type === 'university' ? t('headingInstitution') : t('headingSchool')

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/settings" className="text-ink-muted hover:text-ink">{t('settingsCrumb')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{heading}</span>
      </div>
      <div>
        <h1 className="page-title">{heading}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>
      <InstitutionSettings organization={org as any} userId={user.id} />
    </div>
  )
}