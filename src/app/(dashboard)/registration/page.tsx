import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function RegistrationHome({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const tx = await getTx('auto.dashboardRegistrationPage')
  const { q } = await searchParams
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (!profile?.organization_id) redirect('/dashboard')

  let query = supabase
    .from('learners')
    .select('id, first_name, last_name, admission_number')
    .eq('organization_id', profile.organization_id)
    .eq('is_active', true)
    .order('last_name')
    .limit(50)
  const term = (q ?? '').replace(/[,()%*]/g, ' ').trim()
  if (term) query = query.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,admission_number.ilike.%${term}%`)
  const { data: learners } = await query

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-semibold">{tx('courseRegistration')}</h1>
      <p>
        <Link href="/registration/requests">{tx('amendmentRequests')}</Link> · <Link href="/registration/settings">{tx('windowsAndPrerequisites')}</Link> · <Link href="/admissions">{tx('admissions')}</Link>
      </p>
      <form method="get">
        <input name="q" defaultValue={q ?? ''} placeholder={tx('searchByNameOrAdmission')} style={{ minWidth: 320 }} />{' '}
        <button type="submit">{tx('search')}</button>
      </form>
      <table style={{ width: '100%' }}>
        <thead><tr><th align="left">{tx('student')}</th><th align="left">{tx('admissionNo')}</th><th></th></tr></thead>
        <tbody>
          {(learners ?? []).map((l) => (
            <tr key={l.id}>
              <td>{l.first_name} {l.last_name}</td><td>{l.admission_number}</td>
              <td><Link href={`/registration/student?learner=${l.id}`}>{tx('registerCourses')}</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
