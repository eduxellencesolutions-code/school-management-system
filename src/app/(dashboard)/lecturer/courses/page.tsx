// FILE: src/app/(dashboard)/lecturer/courses/page.tsx
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { getTranslations as getTx } from 'next-intl/server'

export default async function MyCoursesPage() {
  const tx = await getTx('auto.dashboardLecturerCoursesPage')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: courses } = await supabase
    .from('subjects')
    .select('id, name, code, credit_unit, group_id, groups(name, term_id, terms(name))')
    .eq('instructor_id', user!.id)
    .order('code')

  const courseIds = (courses ?? []).map((c: any) => c.id)

  const { data: submissions } = courseIds.length > 0
    ? await supabase.from('course_result_submissions').select('subject_id, status, return_reason').in('subject_id', courseIds)
    : { data: [] }

  const statusBySubject = new Map((submissions ?? []).map((s: any) => [s.subject_id, s]))

  const tw = await getTranslations('workflow')
  const statusLabel: Record<string, { label: string; color: string }> = {
    draft: { label: tw('draft'), color: 'bg-surface-100 text-ink-muted' },
    lecturer_submitted: { label: tw('lecturer_submitted'), color: 'bg-blue-50 text-blue-700' },
    pending_faculty: { label: tw('pending_faculty'), color: 'bg-blue-50 text-blue-700' },
    pending_registry: { label: tw('pending_registry'), color: 'bg-blue-50 text-blue-700' },
    pending_senate: { label: tw('pending_senate'), color: 'bg-purple-50 text-purple-700' },
    senate_approved: { label: tw('senate_approved'), color: 'bg-green-50 text-green-700' },
    published: { label: 'Published', color: 'bg-green-100 text-green-800' },
    returned: { label: 'Returned for correction', color: 'bg-red-50 text-red-700' },
  }

  return (
    <div>
      <h1 className="page-title mb-1">{tx('myCourses')}</h1>
      <p className="page-subtitle mb-6">{tx('everyCourseAssignedToYou')}</p>

      {!courses || courses.length === 0 ? (
        <p className="text-sm text-ink-faint">{tx('noCoursesAssignedToYou')}</p>
      ) : (
        <div className="card divide-y divide-surface-200">
          {courses.map((c: any) => {
            const sub = statusBySubject.get(c.id)
            const status = statusLabel[sub?.status ?? 'draft']
            return (
              <div key={c.id} className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-medium text-ink">{c.code ? `${c.code} — ` : ''}{c.name}</p>
                  <p className="text-xs text-ink-muted">{c.groups?.name} · {c.groups?.terms?.name} · {c.credit_unit ?? '?'} {tx('units')}</p>
                  {sub?.status === 'returned' && sub.return_reason && (
                    <p className="text-xs text-red-600 mt-1">{tx('returned')} {sub.return_reason}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-[10px] font-medium px-2 py-1 rounded-full ${status.color}`}>{status.label}</span>
                  <Link href={`/lecturer/courses/${c.id}/scores`} className="text-xs text-brand-500 hover:underline">{tx('enterScores')}</Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}