import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import SettingsSidebar from '@/components/settings/SettingsSidebar'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { isSchoolAdminRole } from '@/lib/auth/schoolRoles'

export const dynamic = 'force-dynamic'

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: profile } = await supabase
    .from('users')
    .select('*, organization:organizations!users_organization_id_fkey(*)')
    .eq('id', authUser.id)
    .single()

  const isInstitution = !!profile?.organization_id
  const isAdmin = isSchoolAdminRole(profile?.role)

  return (
    <div className="flex gap-6 max-w-7xl mx-auto px-4 py-6">
      <SettingsSidebar
        isInstitution={isInstitution}
        isAdmin={isAdmin}
        isTertiary={profile?.organization?.type === 'university'}
      />
      <div className="flex-1 min-w-0">
        {children}
      </div>
    </div>
  )
}
