import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { School, GraduationCap, ArrowRight } from 'lucide-react'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations } from 'next-intl/server'

export default async function GettingStartedPage() {
  const t = await getTranslations('gettingStarted')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: user } = await supabase
    .from('users').select('*').eq('id', authUser.id).single()

  const orgId = user?.organization_id
  const isSoloTeacher = !orgId && user?.role === 'teacher'
  const isInstitutionAdmin = !!orgId && user?.role === 'admin'

  // Anyone who lands here who isn't one of the two account-creator types
  // (e.g. an invited staff member somehow hitting this route directly)
  // has no welcome variant to show — send them straight to the dashboard.
  if (!isSoloTeacher && !isInstitutionAdmin) {
    redirect('/dashboard')
  }

  // Already seen it, or already fully set up — never show this again.
  const { data: state } = await supabase
    .from('onboarding_state')
    .select('welcome_seen_at')
    .eq('user_id', authUser.id)
    .maybeSingle()

  if (state?.welcome_seen_at) {
    redirect('/dashboard')
  }

  const { data: progress } = await supabase.rpc('get_onboarding_dashboard')
  if (progress?.percent === 100) {
    redirect('/dashboard')
  }

  // Mark as seen now, server-side, before rendering — so navigating away
  // without clicking anything still counts as "shown," matching "don't
  // repeatedly show this to returning users."
  await supabase
    .from('onboarding_state')
    .upsert(
      { user_id: authUser.id, organization_id: orgId ?? null, welcome_seen_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    )

  const { data: org } = orgId
    ? await supabase.from('organizations').select('name, type, type_verification_status').eq('id', orgId).single()
    : { data: null }
  const orgType = org?.type as string | undefined
  const unverified = !!orgId && org?.type_verification_status !== 'verified'
  const noun = orgType === 'university' ? 'institution' : orgType === 'centre' ? 'training centre' : 'school'
  const setupHref = orgType === 'centre' ? '/training/programmes' : '/setup/next'
  const schoolName = org?.name ?? null

  return (
    <div className="max-w-lg mx-auto mt-12 px-4">
      <div className="bg-white border border-gray-200 rounded-xl p-8 text-center">
        <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center mx-auto mb-4">
          {isSoloTeacher ? (
            <GraduationCap size={28} className="text-purple-600" />
          ) : (
            <School size={28} className="text-blue-600" />
          )}
        </div>

        {isSoloTeacher ? (
          <>
            <h1 className="text-xl font-semibold text-gray-900">{t('welcomeTitle')}</h1>
            <p className="text-sm text-gray-600 mt-3 leading-relaxed">
              {t('soloBody')}
            </p>
            <Link
              href="/setup/next"
              className="inline-flex items-center gap-2 mt-6 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-5 py-2.5 rounded-lg"
            >
              {t('soloButton')} <ArrowRight size={16} />
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold text-gray-900">{t('welcomeTitle')}</h1>
            <p className="text-sm text-gray-600 mt-3 leading-relaxed">
              {schoolName ? t('institutionBodyNamed', { name: schoolName }) : t('institutionBodyGeneric', { noun })}
            </p>
            {unverified && (
              <p className="mt-4 text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded p-3">
                {t('unverifiedNote', { noun })}
              </p>
            )}
            <Link href={setupHref} className="inline-flex items-center gap-2 mt-6 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-5 py-2.5 rounded-lg">
              {noun === 'school' ? t('setupButtonSchool') : t('setupButtonInstitution')} <ArrowRight size={16} />
            </Link>
          </>
        )}

        <div className="mt-4">
          <Link href="/dashboard" className="text-xs text-gray-400 hover:text-gray-600">
            {t('goToDashboard')}
          </Link>
        </div>
      </div>
    </div>
  )
}