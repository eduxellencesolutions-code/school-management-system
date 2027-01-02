import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import FeeLedgerManager from '@/components/fees/FeeLedgerManager'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getActiveCampusId } from '@/lib/campus/activeCampus'

export default async function FeeLedgerPage() {
  const t = await getTranslations('feeLedgerPage')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: userRows } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', authUser.id)

  const user = userRows?.[0]
  if (!user?.organization_id) redirect('/dashboard')

  const { data: canViewFees } = await supabase.rpc('has_permission', {
    p_user_id: authUser.id,
    p_permission_key: 'fees.view'
  })
  if (user.role !== 'admin' && !canViewFees) redirect('/dashboard')

  const activeCampusId = await getActiveCampusId(supabase)

  const classBase = supabase
    .from('groups')
    .select('id, name')
    .eq('organization_id', user.organization_id)
    .eq('type', 'class')
    .eq('is_active', true)
    .order('name')
  const { data: classes } = activeCampusId ? await classBase.eq('campus_id', activeCampusId) : await classBase

  const { data: currentTermId } = await (supabase as any).rpc('resolve_current_term', { p_campus: activeCampusId })

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>

      {!classes || classes.length === 0 ? (
        <div className="card p-8 text-center text-sm text-ink-muted">{t('noClasses')}</div>
      ) : (
        <FeeLedgerManager classes={classes} termId={currentTermId ?? null} />
      )}
    </div>
  )
}
