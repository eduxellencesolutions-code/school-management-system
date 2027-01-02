import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import PersonalAiSetup from '@/components/ai-setup/PersonalAiSetup'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: p } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (p?.organization_id) redirect('/settings/ai-setup')
  return <PersonalAiSetup flow="solo_teacher" />
}