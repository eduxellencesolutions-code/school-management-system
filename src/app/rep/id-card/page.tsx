import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import IdCardGenerator from '@/components/representatives/IdCardGenerator'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations as getTx } from 'next-intl/server'

export default async function IdCardPage() {
  const tx = await getTx('auto.repIdCardPage')
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: rep } = await supabase.from('representatives').select('id').eq('user_id', user.id).maybeSingle()
  if (!rep) redirect('/dashboard')

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6">
      <h1 className="text-2xl font-semibold text-gray-900 mb-4">{tx('myIdCard')}</h1>
      <IdCardGenerator />
    </div>
  )
}
