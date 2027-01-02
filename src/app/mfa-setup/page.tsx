import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import MFAEnrollment from '@/components/super-admin/MFAEnrollment'

export const dynamic = 'force-dynamic'

export default async function MfaSetupPage() {
  const t = await getTranslations('mfaSetupPage')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <main className="mx-auto max-w-lg space-y-4 p-6">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-sm text-gray-600">{t('subtitle')}</p>
      <MFAEnrollment />
      <a href="/dashboard" className="inline-block rounded border px-4 py-2 text-sm">{t('continueBtn')}</a>
    </main>
  )
}