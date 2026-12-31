import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getStaffAccess, hasPermission } from '@/lib/auth/getStaffAccess'
import AnnouncementsManager from '@/components/announcements/AnnouncementsManager'
import SchoolAnnouncementsManager from '@/components/announcements/SchoolAnnouncementsManager'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'

export default async function AnnouncementsPage() {
  const t = await getTranslations('announcementsPage')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', authUser.id)
    .single()

  // ── Check if Super Admin or has announcements.manage permission ──
  const access = await getStaffAccess(supabase, authUser.id)
  const isPlatformAdmin = access.isSuperAdmin || hasPermission(access, 'announcements.manage')

  // ── Super Admin → Platform-wide announcements ──
  if (isPlatformAdmin) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="page-title">{t('title')}</h1>
          <p className="page-subtitle">{t('platformSubtitle')}</p>
        </div>
        <AnnouncementsManager />
      </div>
    )
  }

  // ── School Admin → School-specific announcements ──
  if (user?.organization_id && (user?.role === 'admin' || (await supabase.rpc('has_permission', { p_user_id: authUser.id, p_permission_key: 'announcements.post' })).data)) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="page-title">{t('title')}</h1>
          <p className="page-subtitle">{t('schoolSubtitle')}</p>
        </div>
        <SchoolAnnouncementsManager organizationId={user.organization_id} />
      </div>
    )
  }

  // ── Fallback ──
  redirect('/dashboard')
}
