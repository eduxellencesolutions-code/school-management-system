import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { resolveSetupFlow } from '@/lib/setup-flow/resolve'

export const dynamic = 'force-dynamic'

export default async function SetupNextPage() {
  const supabase = await createClient()
  const state = await resolveSetupFlow(supabase)
  if (!state.applicable) redirect('/dashboard')
  redirect(state.next ? state.next.route : state.home)
}