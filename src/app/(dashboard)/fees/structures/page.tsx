// src/app/(dashboard)/fees/structures/page.tsx
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import FeeStructureBuilder from '@/components/fees/FeeStructureBuilder'
import NeedHelp from '@/components/support/NeedHelp'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getActiveCampusId } from '@/lib/campus/activeCampus'

export default async function FeeStructuresPage() {
  const t = await getTranslations('feeStructuresPage')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', authUser.id)
    .single()

  if (!user?.organization_id) redirect('/dashboard')

  const { data: canManage } = await supabase.rpc('has_permission', {
    p_user_id: authUser.id,
    p_permission_key: 'fees.manage_structures',
  })
  if (user.role !== 'admin' && !canManage) redirect('/dashboard')

  const activeCampusId = await getActiveCampusId(supabase)
  const { data: currentTermId } = await (supabase as any).rpc('resolve_current_term', { p_campus: activeCampusId })

  const termsBase = supabase
    .from('terms')
    .select('id, name, session_id, academic_sessions(name)')
    .eq('organization_id', user.organization_id)
    .order('start_date', { ascending: false })
  const { data: terms } = activeCampusId
    ? await (termsBase as any).or(`campus_id.is.null,campus_id.eq.${activeCampusId}`)
    : await termsBase

  const groupsBase = supabase
    .from('groups')
    .select('id, name')
    .eq('organization_id', user.organization_id)
    .eq('type', 'class')
    .eq('is_active', true)
    .order('name')
  const { data: groups } = activeCampusId ? await groupsBase.eq('campus_id', activeCampusId) : await groupsBase

  const { data: categories } = await supabase
    .from('finance_categories')
    .select('id, name')
    .or(`organization_id.is.null,organization_id.eq.${user.organization_id}`)
    .order('name')

  const formattedTerms = (terms ?? []).map((tm: any) => ({
    id: tm.id,
    name: tm.name,
    sessionName: tm.academic_sessions?.name ?? '',
  }))

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="page-title">{t('title')}</h1>
          <NeedHelp text={t('helpText')} />
        </div>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>

      {!terms || terms.length === 0 ? (
        <div className="card p-8 text-center text-sm text-ink-muted">{t('noTerms')}</div>
      ) : (
        <FeeStructureBuilder
          terms={formattedTerms}
          groups={groups ?? []}
          categories={categories ?? []}
          defaultTermId={currentTermId ?? null}
        />
      )}
    </div>
  )
}
