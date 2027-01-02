import type { ReactNode } from 'react'
import PersonalShell from '@/components/personal/PersonalShell'
import SetupFlowGuide from '@/components/setup-flow/SetupFlowGuide'
import { requirePersonal } from '@/lib/personal/ctx'
import { getPersonalT } from '@/lib/personal/i18n'

export const dynamic = 'force-dynamic'

export default async function Layout({ children }: { children: ReactNode }) {
  const { name } = await requirePersonal('solo_lecturer')
  const { text } = await getPersonalT()
  return (
    <PersonalShell title={text('shell.lecturerTitle', 'Solo Lecturer')} name={name} signOutLabel={text('nav.signOut', 'Sign out')} links={[
      { href: '/solo-lecturer', label: text('nav.overview', 'Overview') },
      { href: '/solo-lecturer/sessions', label: text('nav.sessions', 'Sessions') },
      { href: '/solo-lecturer/courses', label: text('nav.courses', 'Courses') },
      { href: '/solo-lecturer/students', label: text('nav.students', 'Students') },
      { href: '/solo-lecturer/level', label: text('nav.levelCoordination', 'Level coordination') },
      { href: '/solo-lecturer/grading', label: text('nav.gradingRules', 'Grading rules') },
      { href: '/solo-lecturer/reports', label: text('nav.reports', 'Reports') },
      { href: '/solo-lecturer/sms', label: text('nav.sms', 'Text messages') },
      { href: '/solo-lecturer/billing', label: text('nav.billing', 'Billing') },
      { href: '/reminder-settings', label: text('nav.reminders', 'Email reminders') },
      { href: '/solo-lecturer/settings', label: text('nav.profile', 'Profile') },
    ]}>
      <SetupFlowGuide />
      {children}
    </PersonalShell>
  )
}