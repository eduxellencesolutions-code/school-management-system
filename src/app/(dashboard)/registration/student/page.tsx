import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { RegistrationPage } from '@/features/registration/RegistrationPage'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function StudentRegistration({ searchParams }: { searchParams: Promise<{ learner?: string }> }) {
  const tx = await getTx('auto.dashboardRegistrationStudentPage')
  const { learner } = await searchParams
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  if (!learner) redirect('/registration')
  const { data: l } = await supabase.from('learners').select('id, first_name, last_name, admission_number').eq('id', learner).maybeSingle()
  if (!l) redirect('/registration')

  return (
    <div className="space-y-6 p-6">
      <p><Link href="/registration">{tx('backToStudents')}</Link></p>
      <h1 className="text-2xl font-semibold">{l.first_name} {l.last_name} <small>{l.admission_number}</small></h1>
      <RegistrationPage learnerId={l.id} isStaff />
    </div>
  )
}
