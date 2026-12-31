import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getCachedUser } from '@/lib/supabase/getCachedUser'
import Link from 'next/link'
import { TicketIcon, GraduationCap, BookOpen, CreditCard, Building2 } from 'lucide-react'
import RepDashboard from '@/components/representatives/RepDashboard'
import LogoutButton from '@/components/super-admin/LogoutButton'
import NotificationBell from '@/components/notifications/NotificationBell'
import AnnouncementBanner from '@/components/announcements/AnnouncementBanner'
import { getTranslations as getTx } from 'next-intl/server'

export default async function RepPage() {
  const tx = await getTx('auto.repPage')
  const supabase = await createClient()
  const { data: { user } } = await getCachedUser()
  if (!user) redirect('/login')

  const { data: rep } = await supabase
    .from('representatives')
    .select('id, photo_status')
    .eq('user_id', user.id)
    .maybeSingle()

  if (!rep) redirect('/dashboard')

  // Mandatory onboarding gate — agreement acceptance and an approved
  // passport are both required before dashboard access, for every rep,
  // not just newly registered ones.
  const { data: latestVersion } = await supabase
    .from('representative_agreement_versions')
    .select('id').order('version', { ascending: false }).limit(1).maybeSingle()

  const agreementAccepted = latestVersion
    ? !!(await supabase
        .from('representative_agreement_acceptances')
        .select('id')
        .eq('representative_id', rep.id)
        .eq('agreement_version_id', latestVersion.id)
        .maybeSingle()).data
    : false

  if (!agreementAccepted || rep.photo_status !== 'approved') {
    redirect('/rep/onboarding')
  }

  return (
    <div className="min-h-screen bg-surface-50 p-6">
      {/* ✅ Header with Support Link + Notification Bell + Logout */}
      <div className="flex justify-end items-center gap-2 max-w-4xl mx-auto mb-4 flex-wrap">
        <Link href="/rep/onboarding" className="btn-secondary btn-sm btn flex items-center gap-1.5">
          <GraduationCap size={14} /> {tx('onboarding')}
        </Link>
        <Link href="/rep/schools" className="btn-secondary btn-sm btn flex items-center gap-1.5">
          <Building2 size={14} /> {tx('mySchoolPortfolio')}
        </Link>
        <Link href="/rep/resources" className="btn-secondary btn-sm btn flex items-center gap-1.5">
          <BookOpen size={14} /> {tx('resourceCentre')}
        </Link>
        <Link href="/rep/id-card" className="btn-secondary btn-sm btn flex items-center gap-1.5">
          <CreditCard size={14} /> {tx('myIdCard')}
        </Link>
        <Link href="/school-support" className="btn-secondary btn-sm btn flex items-center gap-1.5">
          <TicketIcon size={14} /> {tx('support')}
        </Link>
        <NotificationBell />
        <LogoutButton />
      </div>
      <div className="max-w-4xl mx-auto">
        <AnnouncementBanner />
      </div>
      <RepDashboard />
    </div>
  )
}