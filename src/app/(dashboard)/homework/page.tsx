import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import HomeworkManager from '@/components/homework/HomeworkManager'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export default async function HomeworkPage() {
  const t = await getTranslations('hw')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', authUser.id)
    .single()

  const orgId = user?.organization_id
  const isSoloTeacher = !orgId

  // Check permission instead of a hard role check
  const { data: canViewHomework } = orgId
    ? await supabase.rpc('has_permission', {
        p_user_id: authUser.id,
        p_permission_key: 'homework.view'
      })
    : { data: false }

  if (user?.role !== 'admin' && !canViewHomework) redirect('/dashboard')

  const groupsQuery = supabase
    .from('groups')
    .select('id, name')
    .eq('type', 'class')
    .eq('is_active', true)
    .order('sort_order', { ascending: true, nullsFirst: false })
    .order('sort_rank')
    .order('sort_num')
    .order('name')

  const { data: classes } = isSoloTeacher
    ? await groupsQuery.eq('instructor_id', authUser.id)
    : await groupsQuery.eq('organization_id', orgId)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>

      {!classes || classes.length === 0 ? (
        <div className="card p-8 text-center text-sm text-ink-muted">{t('noClasses')}</div>
      ) : (
        <HomeworkManager classes={classes} />
      )}
    </div>
  )
}