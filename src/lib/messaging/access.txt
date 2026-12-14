import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const MESSAGING_ADMIN_ROLES = ['proprietor', 'admin', 'school_admin', 'principal']

export async function requireMessagingAdmin() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!profile?.organization_id || !MESSAGING_ADMIN_ROLES.includes(String(profile.role))) {
    redirect('/dashboard')
  }

  return { supabase, userId: user.id as string, orgId: profile.organization_id as string }
}
