import type { ReactNode } from 'react'
import PersonalShell from '@/components/personal/PersonalShell'
import { requirePersonal } from '@/lib/personal/ctx'

export const dynamic = 'force-dynamic'

export default async function Layout({ children }: { children: ReactNode }) {
  const { name } = await requirePersonal('student')
  return (
    <PersonalShell title="Student Academic Companion" name={name} links={[
      { href: '/my-academics', label: 'Overview' },
      { href: '/my-academics/semesters', label: 'Semesters' },
      { href: '/my-academics/courses', label: 'Lecturer courses' },
      { href: '/my-academics/results', label: 'Released results' },
      { href: '/my-academics/gpa', label: 'GPA and CGPA' },
      { href: '/my-academics/planner', label: 'Planner' },
      { href: '/my-academics/catalogue', label: 'Catalogue' },
      { href: '/my-academics/progress', label: 'Degree progress' },
      { href: '/my-academics/research', label: 'Research' },
      { href: '/my-academics/grading', label: 'Grading rules' },
      { href: '/my-academics/reports', label: 'Reports' },
      { href: '/my-academics/billing', label: 'Billing' },
      { href: '/my-academics/settings', label: 'Profile' },
    ]}>
      {children}
    </PersonalShell>
  )
}