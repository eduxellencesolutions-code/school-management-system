import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getTeacherDashboardData } from '@/lib/teacher-utils'
import { BookOpen, Users, ClipboardList, Crown } from 'lucide-react'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations as getTx } from 'next-intl/server'

export default async function TeacherDashboardPage() {
  const tx = await getTx('auto.dashboardTeacherPage')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users').select('*')
    .eq('id', authUser.id).single()

  const { context, classes, subjects } = await getTeacherDashboardData(authUser.id)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="page-title">{tx('welcome')} {user?.name} 👋</h1>
        <p className="page-subtitle">
          {context.isClassTeacher && `You are the class teacher of ${classes.find(c => c.id === context.classTeacherOf)?.name || 'your class'}`}
          {context.isClassTeacher && context.subjectTeacherOf.length > 0 && ' and '}
          {context.subjectTeacherOf.length > 0 && `You teach ${context.subjectTeacherOf.length} subject${context.subjectTeacherOf.length > 1 ? 's' : ''}`}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Classes Section */}
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users size={16} className="text-brand-500" />
              <h2 className="font-semibold text-sm text-ink">{tx('myClasses')}</h2>
            </div>
            {context.classTeacherOf && (
              <span className="badge badge-amber text-[10px] flex items-center gap-1">
                <Crown size={10} /> {tx('classTeacher')}
              </span>
            )}
          </div>
          <div className="divide-y divide-surface-200">
            {classes.length > 0 ? (
              classes.map(cls => (
                <div key={cls.id} className="px-4 py-3 flex items-center justify-between hover:bg-surface-50 transition-colors">
                  <div>
                    <p className="font-medium text-sm text-ink">{cls.name}</p>
                    <p className="text-xs text-ink-muted">
                      {cls.learner_count?.[0]?.count || 0} {tx('students')}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/scores?class=${cls.id}`} className="btn-secondary btn-sm btn">
                      {tx('scores')}
                    </Link>
                    <Link href={`/classes/${cls.id}`} className="btn-primary btn-sm btn">
                      {tx('view')}
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="px-4 py-8 text-center text-sm text-ink-muted">
                {tx('noClassesAssignedYet')}
              </div>
            )}
          </div>
        </div>

        {/* Subjects Section */}
        <div className="card">
          <div className="card-header">
            <div className="flex items-center gap-2">
              <BookOpen size={16} className="text-green-500" />
              <h2 className="font-semibold text-sm text-ink">{tx('mySubjects')}</h2>
            </div>
          </div>
          <div className="divide-y divide-surface-200">
            {subjects.length > 0 ? (
              subjects.map(subj => (
                <div key={subj.id} className="px-4 py-3 flex items-center justify-between hover:bg-surface-50 transition-colors">
                  <div>
                    <p className="font-medium text-sm text-ink">{subj.name}</p>
                    <p className="text-xs text-ink-muted">
                      {(Array.isArray(subj.group) ? (subj.group as any[])[0]?.name : (subj.group as any)?.name) || tx('noClass')} {subj.code && `· ${subj.code}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/scores?subject=${subj.id}`} className="btn-secondary btn-sm btn">
                      <ClipboardList size={12} /> {tx('scores')}
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="px-4 py-8 text-center text-sm text-ink-muted">
                {tx('noSubjectsAssignedYet')}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card">
          <div className="stat-value">{classes.length}</div>
          <div className="stat-label">{tx('classes')}</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{subjects.length}</div>
          <div className="stat-label">{tx('subjects')}</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">
            {context.isClassTeacher ? tx('classTeacher') : tx('subjectTeacher')}
          </div>
          <div className="stat-label">{tx('role')}</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{context.allAssignments.length}</div>
          <div className="stat-label">{tx('totalAssignments')}</div>
        </div>
      </div>
    </div>
  )
}
