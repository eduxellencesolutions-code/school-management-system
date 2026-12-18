import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import MFAEnrollment from '@/components/super-admin/MFAEnrollment'

export const dynamic = 'force-dynamic'

export default async function MfaSetupPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <main className="mx-auto max-w-lg space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Secure your account</h1>
      <p className="text-sm text-gray-600">
        Your role has access to sensitive school records, so it needs a second step at sign-in.
        Scan the code with an authenticator app, then enter the 6-digit code it shows.
      </p>
      <MFAEnrollment />
      <a href="/dashboard" className="inline-block rounded border px-4 py-2 text-sm">I have finished, continue</a>
    </main>
  )
}
