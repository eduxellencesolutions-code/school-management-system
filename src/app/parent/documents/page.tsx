import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import ParentDocuments from '@/components/parents/ParentDocuments'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'

export default async function ParentDocumentsPage() {
  const t = await getTranslations('parentDocsPage')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')
  const { data: parentAccount } = await supabase.from('parent_accounts').select('id').eq('auth_user_id', authUser.id).single()
  if (!parentAccount) redirect('/login')
  return (
    <div className="min-h-screen bg-surface-50">
      <div className="max-w-2xl mx-auto px-6 py-8 flex flex-col gap-4">
        <Link href="/parent/dashboard" className="text-sm text-ink-muted hover:text-ink">{t('back')}</Link>
        <div>
          <h1 className="page-title">{t('title')}</h1>
          <p className="page-subtitle">{t('subtitle')}</p>
        </div>
        <ParentDocuments />
      </div>
    </div>
  )
}