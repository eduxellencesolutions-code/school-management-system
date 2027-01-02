import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import PromotionCenter from '@/components/promotion/PromotionCenter'
import NeedHelp from '@/components/support/NeedHelp'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getActiveCampusId } from '@/lib/campus/activeCampus'

export default async function PromotionPage() {
  const t = await getTranslations('promotionPage')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('*')
    .eq('id', authUser.id)
    .single()

  const orgId = user?.organization_id

  if (!orgId) redirect('/dashboard')

  const { data: lvRows } = await supabase.from('school_levels').select('level_key').eq('organization_id', orgId).eq('is_active', true)
  const activeLevels: string[] = ((lvRows ?? []) as any[]).map((r) => String(r.level_key))

  const { data: canViewPromotion } = await supabase.rpc('has_permission', {
    p_user_id: authUser.id,
    p_permission_key: 'promotion.view'
  })
  if (user?.role !== 'admin' && !canViewPromotion) redirect('/dashboard')

  const activeCampusId = await getActiveCampusId(supabase)
  const { data: currentTermId } = await (supabase as any).rpc('resolve_current_term', { p_campus: activeCampusId })

  let termId: string | null = null
  let sessionId: string | null = null
  let termLabel: string | null = null

  if (currentTermId) {
    const { data: term } = await supabase
      .from('terms')
      .select('id, name, session_id, session:academic_sessions(name)')
      .eq('id', currentTermId)
      .single()

    if (term) {
      termId = term.id
      sessionId = term.session_id
      const sessionName = (term.session as unknown as { name: string } | null)?.name ?? ''
      termLabel = `${sessionName} — ${term.name}`
    }
  }

  const classesBase = supabase
    .from('groups')
    .select('id, name, arm, school_level')
    .eq('organization_id', orgId)
    .eq('type', 'class')
    .eq('is_active', true)
    .order('sort_order', { ascending: true, nullsFirst: false })
    .order('sort_rank')
    .order('sort_num')
    .order('name')
  const { data: classes } = activeCampusId ? await classesBase.eq('campus_id', activeCampusId) : await classesBase

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="page-title">{t('title')}</h1>
          <NeedHelp text={t('helpText')} />
        </div>
        <p className="page-subtitle">
          {termLabel ? t('reviewingTerm', { term: termLabel }) : t('helpText')}
        </p>
      </div>

      {!termId || !sessionId ? (
        <div className="card p-8 text-center text-sm text-ink-muted">
          {t('noTermSet')}
        </div>
      ) : !classes || classes.length === 0 ? (
        <div className="card p-8 text-center text-sm text-ink-muted">
          {t('noClasses')}
        </div>
      ) : (
        <PromotionCenter classes={classes} levels={activeLevels} sessionId={sessionId} termId={termId} />
      )}
    </div>
  )
}
