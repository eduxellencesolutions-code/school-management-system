import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export async function requireSolo() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase
    .from('users').select('organization_id').eq('id', user.id).single()
  if (profile?.organization_id) redirect('/dashboard')
  return { supabase, user }
}