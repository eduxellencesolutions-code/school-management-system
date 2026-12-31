// FILE: src/app/(dashboard)/settings/institution/page.tsx
'use client'

import { useState, useEffect } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import { setInstitutionType, setGradingScale, setTertiaryPlan } from './actions'
import { useSearchParams, useRouter } from 'next/navigation'
import TertiaryPaymentPanel, { formatCurrency, Entitlement, PendingQuote } from '@/components/billing/TertiaryPaymentPanel'
import FoundingProgrammeCard from '@/components/billing/FoundingProgrammeCard'
import { useTranslations as useTx } from 'next-intl'

interface Tier {
  tier_key: string
  name: string
  min_students: number
  max_students: number | null
  price_per_student_per_term: number | null
  is_custom: boolean
}

interface BillingEstimate {
  plan: string
  tier_name: string
  is_custom: boolean
  billing_cycle: string
  student_count: number
  price_per_student_per_term?: number
  termly_amount?: number
  annual_list_amount?: number
  annual_discount_rate?: number
  annual_discounted_amount?: number
  amount_due?: number
  note?: string
  currency?: string
}

function displayCountry(code: string | null | undefined, locale: string): string {
  if (!code) return '\u2014'
  try {
    const name = new Intl.DisplayNames([locale], { type: 'region' }).of(code.toUpperCase())
    return name && name !== code ? name : code
  } catch {
    return code
  }
}

export default function InstitutionSettingsPage() {
  const tx = useTx('auto.dashboardSettingsInstitutionPage')
  const t = useTranslations('inst')
  const locale = useLocale()
  const supabase = createClient()
  const router = useRouter()
  const searchParams = useSearchParams()
  const error = searchParams.get('error')
  const success = searchParams.get('success')

  const show = (m: string) => (t.has(`msg.${m}`) ? t(`msg.${m}`) : decodeURIComponent(m))

  const [orgType, setOrgType] = useState<string>('school')
  const [activeScale, setActiveScale] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const [tiers, setTiers] = useState<Tier[]>([])
  const [currentTierKey, setCurrentTierKey] = useState<string | null>(null)
  const [currentBillingCycle, setCurrentBillingCycle] = useState<string>('termly')
  const [capabilities, setCapabilities] = useState<string[]>([])
  const [billingEstimate, setBillingEstimate] = useState<BillingEstimate | null>(null)
  const [billingLoading, setBillingLoading] = useState(true)
  const [selectedTierKey, setSelectedTierKey] = useState<string>('')
  const [selectedBillingCycle, setSelectedBillingCycle] = useState<string>('termly')

  const [orgCurrency, setOrgCurrency] = useState<string>('NGN')
  const [tierPrices, setTierPrices] = useState<{ tier_key: string; currency: string; price_per_student_per_term: number }[]>([])
  const [discountRate, setDiscountRate] = useState<number>(0)
  const [termsPerYear, setTermsPerYear] = useState<number>(2)
  const [usdEnabled, setUsdEnabled] = useState<boolean>(false)
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null)
  const [pendingQuote, setPendingQuote] = useState<PendingQuote | null>(null)

  const [location, setLocation] = useState<{ country_code: string | null; region_name: string | null; city: string | null }>({
    country_code: null,
    region_name: null,
    city: null,
  })

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: profile } = await supabase
        .from('users')
        .select('organization_id, role')
        .eq('id', user.id)
        .single()
      if (!profile?.organization_id) return

      const { data: canManageBranding } = await supabase.rpc('has_permission', {
        p_user_id: user.id,
        p_permission_key: 'institution.manage_branding',
      })
      const isAdmin = profile?.role === 'admin' || profile?.role === 'school_admin'
      if (!isAdmin && !canManageBranding) {
        router.replace('/dashboard')
        return
      }

      const { data: org } = await supabase
        .from('organizations')
        .select('type, tertiary_plan, tertiary_billing_cycle, tertiary_billing_currency, country_code, region_name, city')
        .eq('id', profile.organization_id)
        .single()
      if (org) {
        setOrgType(org.type)
        setCurrentTierKey(org.tertiary_plan)
        setOrgCurrency(org.tertiary_billing_currency ?? 'NGN')
        setCurrentBillingCycle(org.tertiary_billing_cycle ?? 'termly')
        setSelectedTierKey(org.tertiary_plan ?? '')
        setSelectedBillingCycle(org.tertiary_billing_cycle ?? 'termly')
        setLocation({
          country_code: org.country_code ?? null,
          region_name: org.region_name ?? null,
          city: org.city ?? null,
        })
      }

      const { data: scaleData } = await supabase.rpc('get_active_tertiary_scale', { p_org_id: profile.organization_id })
      setActiveScale(scaleData)
      setLoading(false)

      if (org?.type === 'university') {
        const { data: tierRows } = await supabase
          .from('tertiary_pricing_tiers')
          .select('tier_key, name, min_students, max_students, price_per_student_per_term, is_custom')
          .eq('is_active', true)
          .order('min_students')
        setTiers(tierRows ?? [])

        const { data: priceRows } = await supabase.from('tertiary_tier_prices').select('tier_key, currency, price_per_student_per_term')
        setTierPrices(priceRows ?? [])
        const { data: pub } = await supabase.rpc('get_public_tertiary_pricing')
        if (pub) {
          setDiscountRate(Number(pub.annual_discount_rate ?? 0))
          setTermsPerYear(Number(pub.terms_per_year ?? 2))
          setUsdEnabled((pub.prices ?? []).some((p: any) => p.currency === 'USD'))
        }
        const { data: ent } = await supabase.rpc('get_tertiary_entitlement', { p_org_id: profile.organization_id })
        setEntitlement(ent ?? null)
        const { data: pq } = await supabase.rpc('get_pending_tertiary_quote', { p_org_id: profile.organization_id })
        setPendingQuote(pq ?? null)

        if (org.tertiary_plan) {
          const { data: capRows } = await supabase
            .from('tertiary_plan_capabilities')
            .select('capability_key')
            .eq('tier_key', org.tertiary_plan)
            .eq('is_enabled', true)
            .eq('customer_visible', true)
          setCapabilities((capRows ?? []).map(c => c.capability_key))

          const { data: estimate, error: estimateError } = await supabase.rpc('get_tertiary_billing_estimate', {
            p_org_id: profile.organization_id,
          })
          if (!estimateError) setBillingEstimate(estimate)
        }
        setBillingLoading(false)
      } else {
        setBillingLoading(false)
      }
    }
    load()
  }, [])

  const isTertiary = orgType === 'university'
  const money = (n: number | null | undefined, currency: string = billingEstimate?.currency ?? orgCurrency) => formatCurrency(n, currency)
  const priceFor = (tier: Tier) => tierPrices.find(p => p.tier_key === tier.tier_key && p.currency === orgCurrency)?.price_per_student_per_term ?? null
  const usdPriceFor = (tier: Tier) => tierPrices.find(p => p.tier_key === tier.tier_key && p.currency === 'USD')?.price_per_student_per_term ?? null
  const shownRate = (base: number | null) =>
    base == null ? null
      : selectedBillingCycle === 'annual' ? (base * termsPerYear * (1 - discountRate)) : base

  return (
    <div className="max-w-lg">
      <h1 className="page-title mb-1">{t('title')}</h1>
      <p className="page-subtitle mb-6">{t('sub')}</p>

      {error && <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4"><p className="text-sm text-red-700">{show(error)}</p></div>}
      {success && <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4"><p className="text-sm text-green-700">{show(success)}</p></div>}

      <div className="card p-6 flex flex-col gap-4 mb-6">
        <h2 className="font-semibold text-sm text-ink">{t('location')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div>
            <p className="text-xs text-ink-faint mb-0.5">{t('country')}</p>
            <p className="text-ink">{displayCountry(location.country_code, locale)}</p>
          </div>
          <div>
            <p className="text-xs text-ink-faint mb-0.5">{t('region')}</p>
            <p className="text-ink">{location.region_name ?? '\u2014'}</p>
          </div>
          <div>
            <p className="text-xs text-ink-faint mb-0.5">{t('city')}</p>
            <p className="text-ink">{location.city ?? '\u2014'}</p>
          </div>
        </div>
        <p className="text-xs text-ink-faint">
          {t('locHelp')}
        </p>
      </div>

      <form action={setInstitutionType} className="card p-6 flex flex-col gap-4 mb-6">
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('type')}</label>
          <select name="type" defaultValue={orgType} className="input">
            <option value="school">{t('typeSchool')}</option>
            <option value="university">{t('typeUni')}</option>
            <option value="centre">{t('typeCentre')}</option>
          </select>
        </div>
        <button type="submit" className="btn-primary btn">{t('saveType')}</button>
      </form>

      {isTertiary && (
        <div className="card p-6 flex flex-col gap-4 mb-6">
          <div>
            <p className="text-sm font-medium text-ink mb-1">{t('scaleCurrent')}</p>
            {loading ? (
              <p className="text-xs text-ink-faint">{t('loading')}</p>
            ) : activeScale ? (
              <p className="text-sm text-ink-muted">{t('scaleMax', { scale: activeScale.scale_type, max: activeScale.max_point })}</p>
            ) : (
              <p className="text-xs text-ink-faint">{t('scaleNone')}</p>
            )}
          </div>

          <form action={setGradingScale} className="flex flex-col gap-3">
            <label className="block text-sm font-medium text-ink mb-1">{t('scaleSelect')}</label>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="scale" value="4_point" defaultChecked={activeScale?.scale_type === 'tertiary_4_point'} />
                {t('s4')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="scale" value="5_point" defaultChecked={activeScale?.scale_type === 'tertiary_5_point'} />
                {t('s5')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="scale" value="7_point" defaultChecked={activeScale?.scale_type === 'tertiary_7_point'} />
                {t('s7')}
              </label>
            </div>
            <button type="submit" className="btn-primary btn w-fit">{t('applyScale')}</button>
            <p className="text-xs text-ink-faint">
              {t('scaleNote')}
            </p>
          </form>
        </div>
      )}

      {isTertiary && (
        <div className="card p-6 flex flex-col gap-4">
          <div>
            <p className="text-sm font-medium text-ink mb-1">{t('billingPlan')}</p>
            {billingLoading ? (
              <p className="text-xs text-ink-faint">{t('loading')}</p>
            ) : currentTierKey ? (
              <div className="flex flex-col gap-1">
                <p className="text-sm text-ink-muted">
                  {t('billedAs', {
                    plan: tiers.find(tier => tier.tier_key === currentTierKey)?.name ?? currentTierKey,
                    cycle: t(currentBillingCycle === 'annual' ? 'annual' : 'termly'),
                  })}
                </p>
                {billingEstimate && !billingEstimate.note && (
                  <div className="text-xs text-ink-muted bg-surface-50 rounded p-3 mt-1 flex flex-col gap-1">
                    <span>{t('students', { count: billingEstimate.student_count, price: money(billingEstimate.price_per_student_per_term) })}</span>
                    <span>{t('termlyAmount', { amount: money(billingEstimate.termly_amount) })}</span>
                    {billingEstimate.billing_cycle === 'annual' && (
                      <span>
                        {t('annualAmount', {
                          pct: Math.round((billingEstimate.annual_discount_rate ?? 0) * 100),
                          amount: money(billingEstimate.annual_discounted_amount),
                        })}
                      </span>
                    )}
                    <span className="font-medium text-ink">{t('due', { amount: money(billingEstimate.amount_due) })}</span>
                  </div>
                )}
                {billingEstimate?.note && (
                  <p className="text-xs text-ink-faint bg-surface-50 rounded p-3 mt-1">{billingEstimate.note}</p>
                )}
                {capabilities.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {capabilities.map(c => (
                      <span key={c} className="badge badge-blue text-[10px]">{c.replace('tertiary.', '').replace(/_/g, ' ')}</span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-faint">{t('noPlan')}</p>
            )}
          </div>

          {currentTierKey && billingEstimate && !billingEstimate.note && billingEstimate.amount_due != null && (
            <>
              <FoundingProgrammeCard />
              <TertiaryPaymentPanel
                estimate={{ amount_due: billingEstimate.amount_due, currency: billingEstimate.currency ?? orgCurrency,
                            student_count: billingEstimate.student_count, billing_cycle: billingEstimate.billing_cycle }}
                entitlement={entitlement}
                pendingQuote={pendingQuote}
              />
            </>
          )}

          <p className="text-sm text-ink-muted">{t('planAutoNote_pre')}<a href="/settings/billing/wizard" className="underline">{t('planAutoNote_link')}</a>{t('planAutoNote_post')}</p>
              <form action={setTertiaryPlan} className="hidden">
            <label className="block text-sm font-medium text-ink mb-1">{t('selectPlan')}</label>
            <div className="flex flex-col gap-2">
              {tiers.map(tier => (
                <label key={tier.tier_key} className="flex items-start gap-2 text-sm border border-surface-200 rounded-lg p-3 cursor-pointer hover:border-brand-300">
                  <input
                    type="radio"
                    name="tier_key"
                    value={tier.tier_key}
                    checked={selectedTierKey === tier.tier_key}
                    onChange={() => setSelectedTierKey(tier.tier_key)}
                    className="mt-0.5"
                  />
                  <span className="flex-1">
                    <span className="font-medium text-ink block">{tier.name}</span>
                    <span className="text-xs text-ink-muted">
                      {tier.max_students
                        ? t('range', { min: tier.min_students.toLocaleString(locale), max: tier.max_students.toLocaleString(locale) })
                        : t('rangeOpen', { min: tier.min_students.toLocaleString(locale) })}
                      {' \u00b7 '}
                      {tier.is_custom ? t('custom')
                        : selectedBillingCycle === 'annual'
                          ? t('perYear', { price: money(shownRate(priceFor(tier))), pct: Math.round(discountRate * 100), terms: termsPerYear })
                          : t('perTerm', { price: money(priceFor(tier)) })}
                      {!tier.is_custom && usdPriceFor(tier) != null && (
                        <span className="block text-[11px] text-ink-faint">
                          {selectedBillingCycle === 'annual'
                            ? t('usdYear', { price: money(shownRate(usdPriceFor(tier)), 'USD') })
                            : t('usdTerm', { price: money(usdPriceFor(tier), 'USD') })} {tx('forInternationalInstitutions')}
                        </span>
                      )}
                    </span>
                  </span>
                </label>
              ))}
            </div>

            <label className="block text-sm font-medium text-ink mb-1 mt-2">{t('cycleLabel')}</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio" name="billing_cycle" value="termly"
                  checked={selectedBillingCycle === 'termly'}
                  onChange={() => setSelectedBillingCycle('termly')}
                />
                {t('termly')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio" name="billing_cycle" value="annual"
                  checked={selectedBillingCycle === 'annual'}
                  onChange={() => setSelectedBillingCycle('annual')}
                />
                {t('annual')}
              </label>
            </div>

            <p className="text-xs text-ink-faint">
              {usdEnabled ? t('usdOn') : t('usdOff')}
            </p>

            <button type="submit" className="btn-primary btn w-fit mt-2" disabled={!selectedTierKey}>
              {currentTierKey ? t('update') : t('set')}
            </button>
            <p className="text-xs text-ink-faint">
              {t('tierNote')}
            </p>
          </form>
        </div>
      )}
    </div>
  )
}
