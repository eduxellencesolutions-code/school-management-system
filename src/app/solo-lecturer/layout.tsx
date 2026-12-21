import type { ReactNode } from 'react'
import PersonalShell from '@/components/personal/PersonalShell'
import { requirePersonal } from '@/lib/personal/ctx'

export const dynamic = 'force-dynamic'

export default async function Layout({ children }: { children: ReactNode }) {
  const { name } = await requirePersonal('solo_lecturer')
  return (
    <PersonalShell title="Solo Lecturer" name={name} links={[
      { href: '/solo-lecturer', label: 'Overview' },
      { href: '/solo-lecturer/sessions', label: 'Sessions' },
      { href: '/solo-lecturer/courses', label: 'Courses' },
      { href: '/solo-lecturer/students', label: 'Students' },
      { href: '/solo-lecturer/grading', label: 'Grading rules' },
      { href: '/solo-lecturer/reports', label: 'Reports' },
      { href: '/solo-lecturer/billing', label: 'Billing' },
      { href: '/solo-lecturer/settings', label: 'Profile' },
    ]}>
      {children}
    </PersonalShell>
  )
}