import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations } from 'next-intl/server'
import { AmendmentQueue } from '@/features/registration/AmendmentQueue'

export const dynamic = 'force-dynamic'

export default async function RequestsPage() {
  const t = await getTranslations('amendmentRequests')
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return (
    <div className="space-y-6 p-6">
      <p><Link href="/registration">{t('back')}</Link></p>
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <AmendmentQueue role="adviser" />
      <AmendmentQueue role="registry" />
    </div>
  )
}