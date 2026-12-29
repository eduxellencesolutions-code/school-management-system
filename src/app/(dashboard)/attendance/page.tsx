import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import AttendanceSheet from '@/components/attendance/AttendanceSheet'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getActiveCampusId, readCampusCookie } from '@/lib/campus/activeCampus'

export default async function AttendancePage() {
  const t = await getTranslations('attend')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users')
    .select('*, organization:organizations!users_organization_id_fkey(*)')
    .eq('id', authUser.id)
    .single()

  const orgId = user?.organization_id
  const isSoloTeacher = !orgId

  // Check permission instead of a hard role check
  const { data: canViewAttendance } = orgId
    ? await supabase.rpc('has_permission', {
        p_user_id: authUser.id,
        p_permission_key: 'attendance.view'
      })
    : { data: false }

  if (user?.role !== 'admin' && !canViewAttendance) redirect('/dashboard')

  // Current term: institutions resolve via campus cookie/RPC, solo teachers use users.current_term_id
  let currentTermId: string | null = null

  if (isSoloTeacher) {
    currentTermId = user?.current_term_id ?? null
  } else {
    const { data: tid } = await (supabase as any).rpc('resolve_current_term', { p_campus: await readCampusCookie() })
    currentTermId = tid ?? null
  }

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
      termLabel = `${sessionName} \u2014 ${term.name}`
    }
  }

  const groupsQuery = supabase
    .from('groups')
    .select('id, name')
    .eq('type', 'class')
    .eq('is_active', true)
    .order('sort_order', { ascending: true, nullsFirst: false })
    .order('sort_rank')
    .order('sort_num')
    .order('name')

  const activeCampusId = isSoloTeacher ? null : await getActiveCampusId(supabase)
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

      {!termId || !sessionId ? (
        <div className="card p-8 text-center text-sm text-ink-muted">{t('noTerm')}</div>
      ) : !classes || classes.length === 0 ? (
        <div className="card p-8 text-center text-sm text-ink-muted">{t('noClasses')}</div>
      ) : (
        <AttendanceSheet classes={classes} termId={termId} sessionId={sessionId} />
      )}
    </div>
  )
}
