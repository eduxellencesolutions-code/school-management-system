import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations } from 'next-intl/server'
import AdmissionsConsole from '@/features/admissions/AdmissionsConsole'

export const dynamic = 'force-dynamic'

export default async function AdmissionsPage() {
  const t = await getTranslations('admissionsPage')
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return (
    <div className="space-y-6 p-6">
      <p><Link href="/registration">{t('courseRegistration')}</Link></p>
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <AdmissionsConsole />
    </div>
  )
}