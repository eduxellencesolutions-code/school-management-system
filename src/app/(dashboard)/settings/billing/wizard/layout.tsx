import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export default async function WizardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (user) {
    const { data: profile } = await supabase
      .from('users').select('organization_id').eq('id', user.id).single()
    if (profile?.organization_id) {
      const { data: org } = await supabase
        .from('organizations').select('type').eq('id', profile.organization_id).single()
      if (org?.type === 'school') redirect('/settings/billing/upgrade')
    }
  }
  return <>{children}</>
}