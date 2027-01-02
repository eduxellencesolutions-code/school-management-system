import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getTranslations, getLocale } from 'next-intl/server'
import { getPlanConfig, PlanKey } from '@/lib/plans/config'
import { FileSliders, BookOpen, User, Mail, Phone, Building, Calendar, Crown, Signature, AlertTriangle } from 'lucide-react'
import Link from 'next/link'
import { getUpgradeOptions } from '@/lib/plans/downgrade'
import MySignatureUpload from '@/components/settings/MySignatureUpload'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations as getTx } from 'next-intl/server'

export default async function SettingsPage() {
  const tx = await getTx('auto.dashboardSettingsPage')
  const t = await getTranslations('settingsPage')
  const tb = await getTranslations('billing')
  const tn = await getTranslations('nav')
  const locale = await getLocale()
  const dateLocale = locale === 'en' ? 'en-GB' : locale

  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: profile } = await supabase
    .from('users')
    .select('*, organization:organizations!users_organization_id_fkey(*)')
    .eq('id', authUser.id)
    .single()

  const org = profile?.organization
  const isInstitution = !!org
  const isSolo = !isInstitution
  const isTertiary = org?.type === 'university'

  const fmt = (s?: string | null) =>
    s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' }) : ''

  let tertiaryTierName: string | null = null
  let tertiaryStatusLine = ''
  if (isTertiary) {
    if (org.tertiary_plan) {
      const { data: tier } = await supabase.from('tertiary_pricing_tiers').select('name').eq('tier_key', org.tertiary_plan).maybeSingle()
      tertiaryTierName = tier?.name ?? org.tertiary_plan
    }
    const { data: e } = await supabase.rpc('get_tertiary_entitlement', { p_org_id: org.id })
    tertiaryStatusLine = !e ? t('statusUnavailable')
      : e.status === 'pilot' ? t('pilotUntil', { date: fmt(e.pilot?.pilot_ends_at) })
      : e.status === 'paid' ? (e.between_periods ? t('paidThrough', { date: fmt(e.paid_until) }) : t('activeUntil', { date: fmt(e.paid_until) }))
      : e.status === 'grace' ? t('overdue', { date: fmt(e.grace_ends_at) })
      : e.status === 'expired' ? t('expiredOn', { date: fmt(e.paid_until) })
      : t('noPayment')
  }

  // isAdmin includes school_admin
  const isAdmin = profile?.role === 'admin' || profile?.role === 'school_admin'

  const currentPlan = (isInstitution ? org?.subscription_plan : profile?.subscription_plan) as PlanKey ?? 'free'
  const currentStatus = (isInstitution ? org?.subscription_status : profile?.subscription_status) ?? 'active'
  const config = getPlanConfig(currentPlan)
  const planLabel = tn.has(`plans.${currentPlan}`) ? tn(`plans.${currentPlan}`) : config.label
  const statusLabel = t.has(`status.${currentStatus}`) ? t(`status.${currentStatus}`) : currentStatus
  const roleKey = profile?.role || 'user'
  const roleLabel = tn.has(`roles.${roleKey}`) ? tn(`roles.${roleKey}`) : (profile?.role || 'User')

  const isPaidPlan = currentPlan !== 'free'
  const canSeeBilling = isAdmin || isSolo

  const canUploadSignature = profile?.role === 'teacher' ||
                             profile?.role === 'lecturer' ||
                             profile?.role === 'assistant' ||
                             profile?.role === 'principal'

  const expiresAt = isInstitution ? org?.subscription_expires_at : profile?.subscription_expires_at
  const daysUntilExpiry = expiresAt
    ? Math.ceil((new Date(expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null

  const isExpiringSoon = currentStatus === 'active' && daysUntilExpiry !== null && daysUntilExpiry <= 3 && daysUntilExpiry >= 0

  const bold = (chunks: React.ReactNode) => <strong>{chunks}</strong>
  const instLink = (chunks: React.ReactNode) => (
    <Link href="/settings/school-profile" className="text-brand-500 hover:underline">{chunks}</Link>
  )

  return (
    <div className="flex flex-col gap-8 max-w-4xl">
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">{t('sub')}</p>
      </div>

      {/* Profile */}
      <div className="card">
        <div className="card-header flex items-center gap-2">
          <User size={16} className="text-brand-500" />
          <h2 className="font-semibold text-sm text-ink">{t('profile')}</h2>
        </div>
        <div className="card-body flex flex-col gap-4">
          <div className="flex items-center gap-4 mb-2">
            <div className="w-14 h-14 rounded-full bg-brand-100 text-brand-700 text-lg font-bold flex items-center justify-center">
              {profile?.name?.slice(0, 2).toUpperCase() || 'U'}
            </div>
            <div>
              <p className="font-semibold text-ink">{profile?.name}</p>
              <p className="text-sm text-ink-muted">{profile?.email}</p>
              <span className="badge badge-gray text-xs mt-1">
                {roleLabel}
                {isAdmin && <span className="ml-1 text-brand-500">{t('adminTag')}</span>}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
              <User size={16} className="text-ink-faint" />
              <div>
                <p className="text-xs text-ink-faint">{t('fullName')}</p>
                <p className="text-sm text-ink">{profile?.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
              <Mail size={16} className="text-ink-faint" />
              <div>
                <p className="text-xs text-ink-faint">{t('email')}</p>
                <p className="text-sm text-ink">{profile?.email}</p>
              </div>
            </div>
            {profile?.phone && (
              <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
                <Phone size={16} className="text-ink-faint" />
                <div>
                  <p className="text-xs text-ink-faint">{t('phone')}</p>
                  <p className="text-sm text-ink">{profile?.phone}</p>
                </div>
              </div>
            )}
            {profile?.created_at && (
              <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
                <Calendar size={16} className="text-ink-faint" />
                <div>
                  <p className="text-xs text-ink-faint">{t('memberSince')}</p>
                  <p className="text-sm text-ink">{new Date(profile.created_at).toLocaleDateString(dateLocale, {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric'
                  })}</p>
                </div>
              </div>
            )}
          </div>

          {canUploadSignature && isInstitution && (
            <div className="mt-4 pt-4 border-t border-surface-200">
              <div className="flex items-center gap-2 mb-3">
                <Signature size={16} className="text-brand-500" />
                <h3 className="font-medium text-sm text-ink">{t('sigTitle')}</h3>
              </div>
              <p className="text-xs text-ink-muted mb-3"><Link href="/settings/account" className="text-sm text-brand-500 hover:underline">{tx('yourSignatureIsManagedUnder')}</Link></p>
              
            </div>
          )}

          {isAdmin && (
            <div className="mt-4 pt-4 border-t border-surface-200">
              <p className="text-xs text-ink-muted">{t.rich('adminNote', { b: bold, a: instLink })}</p>
            </div>
          )}
        </div>
      </div>

      {/* Organization */}
      {org && isInstitution && (
        <div className="card">
          <div className="card-header flex items-center gap-2">
            <Building size={16} className="text-brand-500" />
            <h2 className="font-semibold text-sm text-ink">{t('organization')}</h2>
          </div>
          <div className="card-body flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
                <Building size={16} className="text-ink-faint" />
                <div>
                  <p className="text-xs text-ink-faint">{t('schoolName')}</p>
                  <p className="text-sm text-ink font-medium">{org.school_name || org.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
                <Crown size={16} className="text-ink-faint" />
                <div>
                  <p className="text-xs text-ink-faint">{t('plan')}</p>
                  <p className="text-sm text-ink font-medium">{isTertiary ? (tertiaryTierName ?? t('noPlan')) : planLabel}</p>
                </div>
              </div>
              {org.motto && (
                <div className="md:col-span-2 flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
                  <span className="text-sm text-ink italic">&ldquo;{org.motto}&rdquo;</span>
                </div>
              )}
              {org.address && (
                <div className="md:col-span-2 flex items-center gap-3 p-3 bg-surface-50 rounded-lg">
                  <span className="text-sm text-ink-muted">{org.address}</span>
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="mt-2">
                <Link href="/settings/school-profile" className="btn-secondary btn-sm btn inline-flex items-center gap-2">
                  <Building size={14} /> {t('manageBranding')}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Assessment configuration */}
      {isInstitution && isAdmin && (
        <div className="card">
          <div className="card-header">
            <h2 className="font-semibold text-sm text-ink flex items-center gap-2">
              <FileSliders size={16} className="text-brand-500" />
              {t('assess')}
            </h2>
          </div>
          <div className="card-body flex flex-col gap-3">
            <p className="text-xs text-ink-muted">{t('assessHelp')}</p>
            <div className="flex flex-col gap-2">
              <Link href="/settings/templates" className="flex items-center justify-between p-3 border border-surface-200 rounded hover:border-brand-300 transition-colors group">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-brand-50 flex items-center justify-center shrink-0">
                    <FileSliders size={16} className="text-brand-500" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink">{t('templates')}</p>
                    <p className="text-xs text-ink-muted">{t('templatesDesc')}</p>
                  </div>
                </div>
                <span className="text-xs text-brand-500 font-medium opacity-0 group-hover:opacity-100 transition-opacity">{t('manage')}</span>
              </Link>

              <Link href="/settings/subjects" className="flex items-center justify-between p-3 border border-surface-200 rounded hover:border-brand-300 transition-colors group">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center shrink-0">
                    <BookOpen size={16} className="text-green-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink">{t('subjects')}</p>
                    <p className="text-xs text-ink-muted">{t('subjectsDesc')}</p>
                  </div>
                </div>
                <span className="text-xs text-brand-500 font-medium opacity-0 group-hover:opacity-100 transition-opacity">{t('manage')}</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {isTertiary && isAdmin && (
        <div id="billing" className="card scroll-mt-20">
          <div className="card-header flex items-center justify-between">
            <h2 className="font-semibold text-sm text-ink flex items-center gap-2">
              <Crown size={16} className="text-brand-500" />
              {t('billing')}
            </h2>
            <span className="badge badge-blue">{tertiaryTierName ?? t('noPlan')}</span>
          </div>
          <div className="card-body flex flex-col gap-3">
            <p className="text-sm text-ink">{tertiaryStatusLine}</p>
            <p className="text-xs text-ink-muted">{t('tertiaryHelp')}</p>
            <Link href="/settings/billing/wizard" className="btn-primary btn-sm btn w-fit">{t('wizard')}</Link>
            <Link href="/settings/institution" className="btn-primary btn-sm btn w-fit">{t('managePay')}</Link>
          </div>
        </div>
      )}

      {isInstitution && isAdmin && org?.type === 'centre' && (
        <div id="billing" className="card scroll-mt-20">
          <div className="card-header"><h2 className="font-semibold text-sm text-ink">{t('billing')}</h2></div>
          <div className="card-body flex flex-col gap-3">
            <p className="text-sm text-ink">{t('centreText')}</p>
            <Link href="/settings/billing/wizard" className="btn-primary btn-sm btn w-fit">{t('wizard')}</Link>
          </div>
        </div>
      )}

      {isInstitution && isAdmin && org?.type === 'school' && (
        <div id="billing" className="card scroll-mt-20">
          <div className="card-header flex items-center justify-between">
            <h2 className="font-semibold text-sm text-ink flex items-center gap-2">
              <Crown size={16} className="text-brand-500" />
              {t('billing')}
            </h2>
            <span className="badge badge-green">{tx('allFeaturesIncluded')}</span>
          </div>
          <div className="card-body flex flex-col gap-3">
            <p className="text-sm text-ink">
              {tx('enrolAsManyStudentsAs')}
            </p>
            <Link href="/settings/billing/upgrade" className="btn-primary btn-sm btn w-fit">
              {tx('viewBillingAndPay')}
            </Link>
          </div>
        </div>
      )}

      {canSeeBilling && !isTertiary && org?.type !== 'centre' && org?.type !== 'school' && (
        <div id="billing" className="card scroll-mt-20">
          <div className="card-header flex items-center justify-between">
            <h2 className="font-semibold text-sm text-ink flex items-center gap-2">
              <Crown size={16} className="text-brand-500" />
              {t('billing')}
            </h2>
            <span className="badge badge-blue">{planLabel}</span>
          </div>
          <div className="card-body flex flex-col gap-5">
            {isExpiringSoon && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2">
                <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-amber-800">
                    {daysUntilExpiry === 0 ? tb('renewsToday') : tb('renewsIn', { days: daysUntilExpiry })}
                  </p>
                  <p className="text-xs text-amber-700 mt-0.5">{t('payNow')}</p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <span className={`badge ${currentStatus === 'active' ? 'badge-green' : currentStatus === 'trial' ? 'badge-blue' : 'badge-red'}`}>
                {statusLabel}
              </span>
              {(isInstitution ? org?.subscription_expires_at : profile?.subscription_expires_at) && (
                <span className="text-xs text-ink-muted">
                  {t('renewsExpires', { date: new Date(isInstitution ? org.subscription_expires_at : profile.subscription_expires_at).toLocaleDateString(dateLocale) })}
                </span>
              )}
            </div>

            <Link href="/settings/billing/wizard" className="btn-primary btn-sm btn w-fit">{t('wizard')}</Link>

            {(() => {
              const allUpgrades = getUpgradeOptions(currentPlan, isInstitution)
              const upgrades = allUpgrades.filter(k => k !== 'free')

              return (
                <div className="border-t border-surface-200 pt-4 flex flex-col gap-5">
                  {(currentStatus === 'expired' || currentStatus === 'grace_period' || isExpiringSoon) && isPaidPlan && (
                    <div>
                      <p className="text-sm font-medium mb-3 text-red-600">
                        {currentStatus === 'expired'
                          ? t('renewExpired')
                          : currentStatus === 'grace_period'
                          ? t('renewGrace')
                          : t('renewEarly')}
                      </p>
                      <Link
                        href="/settings/billing/upgrade"
                        className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition"
                      >
                        {t('renewBtn')}
                      </Link>
                    </div>
                  )}

                  {upgrades.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-ink mb-3">{t('upgradeAvail')}</p>
                      <Link
                        href="/settings/billing/upgrade"
                        className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition"
                      >
                        {t('upgradeBtn')}
                      </Link>
                    </div>
                  )}
                </div>
              )
            })()}
          </div>
        </div>
      )}
    </div>
  )
}
