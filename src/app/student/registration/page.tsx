// FILE: src/app/student/registration/page.tsx
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { RegistrationPage } from '@/features/registration/RegistrationPage'
import '@/features/registration/registration.css'

export const dynamic = 'force-dynamic'

export default async function StudentRegistrationRoute() {
  const supabase = await createClient()
  const { data: learnerId } = await supabase.rpc('get_my_learner_id')

  if (!learnerId) {
    redirect('/login?error=' + encodeURIComponent('This login is not linked to a student portal account.'))
  }

  return <RegistrationPage learnerId={learnerId as string} />
}