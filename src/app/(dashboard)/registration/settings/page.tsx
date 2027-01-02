import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations } from 'next-intl/server'
import { RegistrationSettings } from '@/features/registration/RegistrationSettings'

export const dynamic = 'force-dynamic'

export default async function RegistrationSettingsPage() {
  const t = await getTranslations('registrationSettings')
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return (
    <div className="space-y-6 p-6">
      <p><Link href="/registration">{t('back')}</Link></p>
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <RegistrationSettings />
    </div>
  )
}