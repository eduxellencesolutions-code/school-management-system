import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import PromotionRulesForm from '@/components/promotion/PromotionRulesForm'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export default async function PromotionRulesPage() {
  const t = await getTranslations('promotionRulesPage')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', authUser.id)
    .single()

  if (!user?.organization_id) redirect('/dashboard')

  const { data: canConfigureRules } = await supabase.rpc('has_permission', {
    p_user_id: authUser.id,
    p_permission_key: 'promotion.configure_rules'
  })
  if (user.role !== 'admin' && !canConfigureRules) redirect('/dashboard')

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>
      <PromotionRulesForm />
    </div>
  )
}