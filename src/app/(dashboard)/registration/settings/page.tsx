import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { RegistrationSettings } from '@/features/registration/RegistrationSettings'

export const dynamic = 'force-dynamic'

export default async function RegistrationSettingsPage() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return (
    <div className="space-y-6 p-6">
      <p><Link href="/registration">Back</Link></p>
      <h1 className="text-2xl font-semibold">Registration windows and prerequisites</h1>
      <RegistrationSettings />
    </div>
  )
}
