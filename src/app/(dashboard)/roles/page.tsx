import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import RolesManager from '@/components/roles/RolesManager'
import MarkReviewedButton from '@/components/setup-flow/MarkReviewedButton'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export default async function RolesPage() {
  const t = await getTranslations('roles')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', authUser.id)
    .single()

  if (!user?.organization_id) redirect('/dashboard')
  if (user.role !== 'admin') redirect('/dashboard')

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('sub')}</p>
      </div>
      <MarkReviewedButton stepKey="roles" />
      <RolesManager />
    </div>
  )
}
