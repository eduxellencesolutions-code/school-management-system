import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import RatingGrid from '@/components/psychomotor/RatingGrid'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getActiveCampusId } from '@/lib/campus/activeCampus'

export default async function PsychomotorPage() {
  const t = await getTranslations('psy')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('*')
    .eq('id', authUser.id)
    .single()

  const orgId = user?.organization_id
  const isSoloTeacher = !orgId
  const activeCampusId = isSoloTeacher ? null : await getActiveCampusId(supabase)

  let currentTermId: string | null = null

  if (isSoloTeacher) {
    currentTermId = user?.current_term_id ?? null
  } else {
    const { data: tid } = await (supabase as any).rpc('resolve_current_term', { p_campus: activeCampusId })
    currentTermId = tid ?? null
  }

  let termId: string | null = null
  let termLabel: string | null = null

  if (currentTermId) {
    const { data: term } = await supabase
      .from('terms')
      .select('id, name, session:academic_sessions(name)')
      .eq('id', currentTermId)
      .single()

    if (term) {
      termId = term.id
      const sessionName = (term.session as unknown as { name: string } | null)?.name ?? ''
      termLabel = `${sessionName} \u2014 ${term.name}`
    }
  }

  const groupsQuery = supabase
    .from('groups')
    .select('id, name')
    .eq('type', 'class')
    .eq('is_active', true)
    .order('name')

  const { data: classes } = isSoloTeacher
    ? await groupsQuery.eq('instructor_id', authUser.id)
    : activeCampusId
      ? await groupsQuery.eq('organization_id', orgId).eq('campus_id', activeCampusId)
      : await groupsQuery.eq('organization_id', orgId)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">
          {termLabel ? t('subTerm', { term: termLabel }) : t('subDefault')}
        </p>
      </div>

      {!termId ? (
        <div className="card p-8 text-center text-sm text-ink-muted">{t('noTerm')}</div>
      ) : !classes || classes.length === 0 ? (
        <div className="card p-8 text-center text-sm text-ink-muted">{t('noClasses')}</div>
      ) : (
        <RatingGrid classes={classes} termId={termId} />
      )}
    </div>
  )
}
