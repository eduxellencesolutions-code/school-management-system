// src/app/(dashboard)/executive/notifications/page.tsx
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import NotificationSettings from '@/components/executive/NotificationSettings'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export default async function ExecutiveNotificationsPage() {
  const t = await getTranslations('executiveNotificationsPage')
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>
      <NotificationSettings />
    </div>
  )
}