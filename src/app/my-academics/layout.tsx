import type { ReactNode } from 'react'
import PersonalShell from '@/components/personal/PersonalShell'
import SetupFlowGuide from '@/components/setup-flow/SetupFlowGuide'
import { requirePersonal } from '@/lib/personal/ctx'
import { getPersonalT } from '@/lib/personal/i18n'

export const dynamic = 'force-dynamic'

export default async function Layout({ children }: { children: ReactNode }) {
  const { name } = await requirePersonal('student')
  const { text } = await getPersonalT()
  return (
    <PersonalShell title={text('shell.studentTitle', 'Student Academic Companion')} name={name} signOutLabel={text('nav.signOut', 'Sign out')} links={[
      { href: '/my-academics', label: text('nav.overview', 'Overview') },
      { href: '/my-academics/semesters', label: text('nav.semesters', 'Semesters') },
      { href: '/my-academics/courses', label: text('nav.lecturerCourses', 'Lecturer courses') },
      { href: '/my-academics/results', label: text('nav.releasedResults', 'Released results') },
      { href: '/my-academics/gpa', label: text('nav.gpaCgpa', 'GPA and CGPA') },
      { href: '/my-academics/planner', label: text('nav.planner', 'Planner') },
      { href: '/my-academics/catalogue', label: text('nav.catalogue', 'Catalogue') },
      { href: '/my-academics/progress', label: text('nav.degreeProgress', 'Degree progress') },
      { href: '/my-academics/research', label: text('nav.research', 'Research') },
      { href: '/my-academics/grading', label: text('nav.gradingRules', 'Grading rules') },
      { href: '/my-academics/reports', label: text('nav.reports', 'Reports') },
      { href: '/my-academics/billing', label: text('nav.billing', 'Billing') },
      { href: '/reminder-settings', label: text('nav.reminders', 'Email reminders') },
      { href: '/my-academics/settings', label: text('nav.profile', 'Profile') },
    ]}>
      <SetupFlowGuide />
      {children}
    </PersonalShell>
  )
}