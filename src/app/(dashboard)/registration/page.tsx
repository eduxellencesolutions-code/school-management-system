import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export const dynamic = 'force-dynamic'

export default async function RegistrationHome({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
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
      <h1 className="text-2xl font-semibold">Course registration</h1>
      <p>
        <Link href="/registration/requests">Amendment requests</Link> · <Link href="/registration/settings">Windows and prerequisites</Link> · <Link href="/admissions">Admissions</Link>
      </p>
      <form method="get">
        <input name="q" defaultValue={q ?? ''} placeholder="Search by name or admission number" style={{ minWidth: 320 }} />{' '}
        <button type="submit">Search</button>
      </form>
      <table style={{ width: '100%' }}>
        <thead><tr><th align="left">Student</th><th align="left">Admission no.</th><th></th></tr></thead>
        <tbody>
          {(learners ?? []).map((l) => (
            <tr key={l.id}>
              <td>{l.first_name} {l.last_name}</td><td>{l.admission_number}</td>
              <td><Link href={`/registration/student?learner=${l.id}`}>Register courses</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
