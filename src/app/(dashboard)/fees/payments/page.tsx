// src/app/(dashboard)/fees/payments/page.tsx
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import PaymentRecorder from '@/components/fees/PaymentRecorder'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getActiveCampusId } from '@/lib/campus/activeCampus'

export default async function PaymentsPage() {
  const t = await getTranslations('feePaymentsPage')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', authUser.id)
    .single()

  if (!user?.organization_id) redirect('/dashboard')

  const { data: canRecord } = await supabase.rpc('has_permission', {
    p_user_id: authUser.id,
    p_permission_key: 'fees.record_payment',
  })
  if (user.role !== 'admin' && !canRecord) redirect('/dashboard')

  const { data: canVoid } = await supabase.rpc('has_permission', {
    p_user_id: authUser.id,
    p_permission_key: 'fees.void_payment',
  })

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
        <PaymentRecorder classes={classes} termId={currentTermId ?? null} canVoid={user.role === 'admin' || !!canVoid} />
      )}
    </div>
  )
}
