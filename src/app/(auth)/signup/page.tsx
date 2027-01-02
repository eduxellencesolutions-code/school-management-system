'use client'

import { Suspense, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { CountrySelect, StateSelect, CitySelect } from 'react-country-state-city'
import 'react-country-state-city/dist/react-country-state-city.css'
import { createClient } from '@/lib/supabase/client'
import { Eye, EyeOff, School, Building2, User, BookOpen, GraduationCap, Users } from 'lucide-react'

const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue',
  'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu',
  'FCT', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi',
  'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun',
  'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara',
]

type AccountType = 'individual' | 'organization' | 'representative' | 'solo_lecturer' | 'student'

const TILES: { key: string; account_type: AccountType; org_type?: 'school' | 'university'; icon: typeof School; title: string; text: string }[] = [
  { key: 'k12', account_type: 'organization', org_type: 'school', icon: School, title: 'K-12 School', text: 'Nursery, primary and secondary schools.' },
  { key: 'higher', account_type: 'organization', org_type: 'university', icon: Building2, title: 'Higher Institution', text: 'Universities, polytechnics, colleges and institutes.' },
  { key: 'teacher', account_type: 'individual', icon: User, title: 'Solo Teacher', text: 'For an independent teacher. Manage your own classes, enter scores and generate report cards.' },
  { key: 'lecturer', account_type: 'solo_lecturer', icon: BookOpen, title: 'Solo Lecturer', text: 'Manage your courses, enter student scores, calculate grades and generate result reports.' },
  { key: 'student', account_type: 'student', icon: GraduationCap, title: 'Student', text: 'Record your grades, calculate GPA and CGPA and track your academic progress.' },
  { key: 'rep', account_type: 'representative', icon: Users, title: 'Representative', text: 'Introduce institutions to Eduxellence and earn commission.' },
]

const INSTITUTION_TYPES: [string, string][] = [
  ['university', 'University'], ['polytechnic', 'Polytechnic'], ['college_of_education', 'College of Education'],
  ['monotechnic', 'Monotechnic'], ['institute', 'Institute'], ['other', 'Other'],
]
const EMPLOYMENT: [string, string][] = [
  ['full_time', 'Full-time'], ['part_time', 'Part-time'], ['adjunct', 'Adjunct'], ['visiting', 'Visiting'],
  ['contract', 'Contract'], ['independent', 'Independent or private tutor at tertiary level'],
]
const LEVELS: [string, string][] = [
  ['undergraduate', 'Undergraduate'], ['pgd', 'Postgraduate diploma'], ['masters', "Master's"], ['mphil', 'MPhil'], ['phd', 'PhD'], ['other', 'Other'],
]

function trackSignupLead(accountType: AccountType) {
  if (typeof window === 'undefined') return
  const w = window as unknown as { gtag?: (...args: unknown[]) => void }
  if (typeof w.gtag === 'function') {
    w.gtag('event', 'generate_lead', {
      event_category: 'signup',
      account_type: accountType,
    })
  }
}

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  )
}

function SignupForm() {
  const t = useTranslations('signupPage')
  const tx = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback)
  const ta = useTranslations('auto.signupExtras')
  const router = useRouter()
  const searchParams = useSearchParams()
  const referralCode = searchParams.get('ref')
  const preType = searchParams.get('type')
  const preTile = preType === 'solo-lecturer' ? 'lecturer' : preType === 'student' ? 'student' : null
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState<1 | 2>(1)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [, setCaptchaToken] = useState<string | undefined>()
  const captcha = useRef<TurnstileInstance>(null)
  const [tile, setTile] = useState<string>(preTile ?? 'teacher')

  const [countryId, setCountryId] = useState<number>(0)
  const [stateId, setStateId] = useState<number>(0)
  const [countryCode, setCountryCode] = useState<string>('')
  const [regionCode, setRegionCode] = useState<string>('')
  const [regionName, setRegionName] = useState<string>('')
  const [cityName, setCityName] = useState<string>('')

  const schema = z.object({
    name: z.string().min(2, t('errName')),
    email: z.string().email(t('errEmail')),
    password: z.string().min(8, t('errPassword')),
    confirmPassword: z.string().min(8, t('errConfirm')),
    account_type: z.enum(['individual', 'organization', 'representative', 'solo_lecturer', 'student']),
    org_name: z.string().optional(),
    org_type: z.enum(['school', 'university', 'centre']).optional(),
    rep_phone: z.string().optional(),
    rep_state: z.string().optional(),
    referral_code: z.string().optional(),
    title: z.string().optional(),
    institution_name: z.string().optional(),
    institution_type: z.string().optional(),
    faculty: z.string().optional(),
    department: z.string().optional(),
    designation: z.string().optional(),
    employment_type: z.string().optional(),
    level_of_study: z.string().optional(),
    programme: z.string().optional(),
    phone: z.string().optional(),
  }).refine(data => data.password === data.confirmPassword, {
    message: t('errMismatch'),
    path: ['confirmPassword'],
  }).refine(data => {
    if (data.account_type === 'organization' && !data.org_name?.trim()) return false
    return true
  }, {
    message: t('errSchool'),
    path: ['org_name'],
  }).refine(data => {
    if (data.account_type === 'representative' && !data.rep_state) return false
    return true
  }, {
    message: t('errState'),
    path: ['rep_state'],
  })

  type FormData = z.infer<typeof schema>

  const { register, handleSubmit, watch, trigger, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { account_type: (preTile === 'lecturer' ? 'solo_lecturer' : preTile === 'student' ? 'student' : 'individual') as 'individual' | 'solo_lecturer' | 'student', org_type: 'school', referral_code: referralCode ?? '' },
  })

  const accountType = watch('account_type')
  const orgType = watch('org_type')
  const password = watch('password')
  const confirmPassword = watch('confirmPassword')
  const isPersonal = accountType === 'solo_lecturer' || accountType === 'student'

  function chooseTile(key: string) {
    const tl = TILES.find(x => x.key === key)
    if (!tl) return
    setTile(key)
    setValue('account_type', tl.account_type)
    if (tl.org_type) setValue('org_type', tl.org_type)
  }

  function goToThankYou(type: string, nextPath: string, extra?: Record<string, string>) {
    trackSignupLead(type as AccountType)
    const params = new URLSearchParams({ type, next: nextPath, ...(extra ?? {}) })
    router.push(`/thank-you?${params.toString()}`)
  }

  async function onSubmit(data: FormData) {
    setLoading(true)
    try {
      const personal = data.account_type === 'solo_lecturer' || data.account_type === 'student'
      if (personal && !countryCode) {
        throw new Error(tx('errCountry', 'Please select your country. It sets your payment currency.'))
      }
      const supabase = createClient()
      const metadata: Record<string, string> = {
        name: data.name.trim(),
        role: data.account_type === 'organization' ? 'admin' : data.account_type === 'representative' ? 'representative' : 'teacher',
      }

      if (personal) {
        metadata.personal_type = data.account_type
        metadata.country_code = countryCode
        const optional: Record<string, string | undefined> = {
          title: data.title, institution_name: data.institution_name, institution_type: data.institution_type,
          faculty: data.faculty, department: data.department, designation: data.designation,
          employment_type: data.employment_type, level_of_study: data.level_of_study, programme: data.programme, phone: data.phone,
        }
        for (const [k, v] of Object.entries(optional)) if (v && v.trim()) metadata[k] = v.trim()
      }

      if (data.account_type === 'organization' && data.org_name) {
        metadata.organization_name = data.org_name.trim()
        metadata.organization_type = data.org_type ?? 'school'
        metadata.organization_country_code = countryCode
        metadata.organization_region_code = regionCode
        metadata.organization_region_name = regionName
        metadata.organization_city = cityName
      }

      const refInput = data.account_type === 'representative' ? '' : (data.referral_code ?? '').trim()
      if (refInput) {
        const { data: chk } = await supabase.rpc('validate_referral_code', { p_code: refInput })
        if (!(chk as { valid?: boolean } | null)?.valid) {
          throw new Error(t.has('errReferralInvalid') ? t('errReferralInvalid') : 'That referral code is not valid. Check it, or leave the field blank.')
        }
        metadata.referral_code = refInput
      }
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: data.email.trim(),
        password: data.password,
        options: { data: metadata },
      })

      captcha.current?.reset()
      setCaptchaToken(undefined)

      if (authError) throw new Error(authError.message)
      if (!authData.user) throw new Error(t('toastFail'))

      const submittedReferralCode = data.referral_code?.trim()
      if (submittedReferralCode) {
        await fetch('/api/representatives/record-referral', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ referralCode: submittedReferralCode, userId: authData.user.id }),
        }).catch(() => {})
      }

      if (authData.session === null && authData.user.identities?.length === 0) {
        toast.error(t('toastExists'))
        return
      }

      if (authData.session === null) {
        if (data.account_type === 'representative') {
          toast.success(t('toastRepCreated'))
        } else {
          toast.success(t('toastCreated'))
        }
        goToThankYou(data.account_type, '/login?msg=confirm_email', { confirm: '1' })
        return
      }

      if (data.account_type === 'representative') {
        const repRes = await fetch('/api/representatives/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: data.name.trim(),
            email: data.email.trim(),
            phone: data.rep_phone?.trim() || undefined,
            state: data.rep_state,
          }),
        })
        const repResult = await repRes.json()

        if (!repRes.ok) {
          toast.error(repResult.error || t('toastRepFailed'))
          router.push('/apply-representative')
          return
        }

        toast.success(t('toastWelcomeRep', { code: repResult.referralCode }))
        goToThankYou('representative', '/rep', { code: String(repResult.referralCode ?? '') })
        return
      }

      if (personal) {
        toast.success(t('toastWelcome'))
        goToThankYou(data.account_type, data.account_type === 'student' ? '/my-academics' : '/solo-lecturer')
        return
      }

      toast.success(
        data.account_type === 'organization'
          ? t('toastWelcomeSchool', { school: data.org_name ?? '' })
          : t('toastWelcome')
      )
      goToThankYou(data.account_type, '/getting-started', { school: data.org_name ?? '' })
    } catch (err: unknown) {
      console.error('Signup error:', err)
      captcha.current?.reset()
      setCaptchaToken(undefined)
      toast.error(err instanceof Error ? err.message : t('toastFailGeneric'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="card p-8 max-w-xl mx-auto">
      <h2 className="text-lg font-semibold text-ink mb-1">{t('title')}</h2>
      <p className="text-sm text-ink-muted mb-6">
        {t('haveAccount')}{' '}
        <Link href="/login" className="text-brand-500 hover:underline font-medium">{t('signIn')}</Link>
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        {step === 1 && (
          <>
            <div>
              <label className="block text-sm font-medium text-ink mb-2">{t('signUpAs')}</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TILES.map(opt => {
                  const Icon = opt.icon
                  const selected = tile === opt.key
                  return (
                    <button
                      type="button"
                      key={opt.key}
                      onClick={() => chooseTile(opt.key)}
                      className={`flex flex-col items-start gap-1 p-3 border rounded text-left transition-colors ${selected ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-surface-200 text-ink-muted hover:border-brand-300'}`}
                    >
                      <span className="flex items-center gap-2 text-sm font-medium"><Icon size={16} /> {opt.title}</span>
                      <span className="text-xs leading-snug">{opt.text}</span>
                    </button>
                  )
                })}
              </div>
              <input type="hidden" {...register('account_type')} />
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('fullName')}</label>
              <input type="text" placeholder={t('fullNamePh')} className="input" {...register('name')} />
              {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('email')}</label>
              <input type="email" placeholder={t('emailPh')} className="input" {...register('email')} />
              {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('password')}</label>
              <div className="relative">
                <input type={showPassword ? 'text' : 'password'} placeholder={t('passwordPh')} className="input pr-10" {...register('password')} />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink transition-colors">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('confirmPassword')}</label>
              <div className="relative">
                <input type={showConfirmPassword ? 'text' : 'password'} placeholder={t('confirmPh')} className="input pr-10" {...register('confirmPassword')} />
                <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink transition-colors">
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.confirmPassword && <p className="text-xs text-red-500 mt-1">{errors.confirmPassword.message}</p>}
              {password && confirmPassword && password !== confirmPassword && <p className="text-xs text-red-500 mt-1">{t('passwordsMismatch')}</p>}
              {password && confirmPassword && password === confirmPassword && <p className="text-xs text-green-500 mt-1">{t('passwordsMatch')}</p>}
            </div>

            {isPersonal && (
              <>
                <div>
                  <label className="block text-sm font-medium text-ink mb-1">{tx('country', 'Country')}</label>
                  <CountrySelect
                    onChange={(e: any) => setCountryCode(e?.iso2?.toUpperCase() ?? '')}
                    placeHolder={t('selectCountry')}
                  />
                  <p className="text-xs text-ink-faint mt-1">{tx('countryHelp', 'Your country sets your payment currency.')}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {accountType === 'solo_lecturer' && (
                    <div>
                      <label className="block text-sm font-medium text-ink mb-1">{tx('acTitle', 'Academic title')}</label>
                      <input type="text" placeholder={ta('titleExample')} className="input" {...register('title')} />
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">{tx('institution', 'Institution')} <span className="text-ink-faint font-normal">{t('referralOptional')}</span></label>
                    <input type="text" className="input" {...register('institution_name')} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">{tx('institutionKind', 'Institution type')}</label>
                    <select className="input" defaultValue="" {...register('institution_type')}>
                      <option value="">{ta('notStated')}</option>
                      {INSTITUTION_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">{tx('facultyLabel', 'Faculty or school')}</label>
                    <input type="text" className="input" {...register('faculty')} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">{tx('departmentLabel', 'Department')}</label>
                    <input type="text" className="input" {...register('department')} />
                  </div>
                  {accountType === 'solo_lecturer' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-ink mb-1">{tx('designationLabel', 'Academic designation or rank')}</label>
                        <input type="text" placeholder={ta('designationExample')} className="input" {...register('designation')} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-ink mb-1">{tx('employmentLabel', 'Employment type')}</label>
                        <select className="input" defaultValue="" {...register('employment_type')}>
                          <option value="">{ta('notStated')}</option>
                          {EMPLOYMENT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </div>
                    </>
                  )}
                  {accountType === 'student' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-ink mb-1">{tx('programmeLabel', 'Programme')}</label>
                        <input type="text" placeholder={ta('programmeExample')} className="input" {...register('programme')} />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-ink mb-1">{tx('levelLabel', 'Level of study')}</label>
                        <select className="input" defaultValue="" {...register('level_of_study')}>
                          <option value="">{ta('notStated')}</option>
                          {LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1">{t('phone')}</label>
                    <input type="tel" placeholder="08012345678" className="input" {...register('phone')} />
                  </div>
                </div>
              </>
            )}

            {accountType !== 'representative' && (
              <div>
                <label className="block text-sm font-medium text-ink mb-1">
                  {t('referralCode')} <span className="text-ink-faint font-normal">{t('referralOptional')}</span>
                </label>
                <input type="text" placeholder={t('referralPh')} className="input" {...register('referral_code')} />
                <p className="text-xs text-ink-faint mt-1">{t('referralHelp')}</p>
              </div>
            )}

            {accountType === 'representative' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-ink mb-1">{t('phone')}</label>
                  <input type="tel" placeholder="08012345678" className="input" {...register('rep_phone')} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink mb-1">{t('state')}</label>
                  <select className="input" {...register('rep_state')} defaultValue="">
                    <option value="" disabled>{t('statePh')}</option>
                    {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  {errors.rep_state && <p className="text-xs text-red-500 mt-1">{errors.rep_state.message}</p>}
                </div>
                <div className="bg-brand-50 border border-brand-200 rounded p-3 text-xs text-brand-700">{t('repInfo')}</div>
              </>
            )}

            {accountType === 'organization' ? (
              <button type="button" onClick={async () => {
                const valid = await trigger(['name', 'email', 'password', 'confirmPassword', 'account_type'])
                if (valid) setStep(2)
              }} className="btn-primary btn mt-2">
                {t('nextSchool')}
              </button>
            ) : (
              <>
                {isPersonal && (
                  <div className="bg-surface-50 border border-surface-200 rounded p-3 text-xs text-ink-muted">
                    {accountType === 'solo_lecturer'
                      ? tx('lecturerInfo', 'Solo Lecturer is an independent personal workspace. It does not need your institution to subscribe, and it is not an officially authorised institutional result-processing account.')
                      : tx('studentInfo', 'Your personal academic record works on its own. You do not need your institution to use Eduxellence. Grades you enter yourself are labelled as self-recorded.')}
                  </div>
                )}
                <button type="submit" disabled={loading} className="btn-primary btn mt-2">
                  {loading ? t('creating') : accountType === 'representative' ? t('createAndApply') : isPersonal ? tx('createAccount', 'Create account') : t('createFree')}
                </button>
              </>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <div className="flex items-center gap-2 mb-2">
              <button type="button" onClick={() => setStep(1)} className="text-ink-muted hover:text-ink text-sm">
                {t('back')}
              </button>
              <span className="text-sm font-medium text-ink">{t('schoolDetails')}</span>
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('schoolName')}</label>
              <input type="text" placeholder={t('schoolNamePh')} className="input" {...register('org_name')} />
              {errors.org_name && <p className="text-xs text-red-500 mt-1">{errors.org_name.message}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">
                {t('institutionType')} <span className="text-ink-faint font-normal">{t('proposed')}</span>
              </label>
              <select className="input" {...register('org_type')}>
                <option value="school">{t('typeSchool')}</option>
                <option value="university">{t('typeUniversity')}</option>
                <option value="centre">{t('typeCentre')}</option>
              </select>
              <p className="text-xs text-ink-faint mt-1">{t('typeHelp')}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('country')}</label>
              <CountrySelect
                onChange={(e: any) => {
                  setCountryId(e?.id ?? 0)
                  setCountryCode(e?.iso2?.toUpperCase() ?? '')
                  setStateId(0)
                  setRegionCode('')
                  setRegionName('')
                  setCityName('')
                }}
                placeHolder={t('selectCountry')}
              />
            </div>

            {countryId > 0 && (
              <div>
                <label className="block text-sm font-medium text-ink mb-1">{t('region')}</label>
                <StateSelect
                  countryid={countryId}
                  onChange={(e: any) => {
                    setStateId(e?.id ?? 0)
                    const iso = e?.iso2 ? String(e.iso2).toUpperCase() : ''
                    setRegionCode(iso ? `${countryCode}-${iso}` : '')
                    setRegionName(e?.name ?? '')
                    setCityName('')
                  }}
                  placeHolder={t('selectRegion')}
                />
              </div>
            )}

            {stateId > 0 && (
              <div>
                <label className="block text-sm font-medium text-ink mb-1">{t('city')}</label>
                <CitySelect
                  countryid={countryId}
                  stateid={stateId}
                  onChange={(e: any) => setCityName(e?.name ?? '')}
                  placeHolder={t('city')}
                />
              </div>
            )}

            <div className="bg-brand-50 border border-brand-200 rounded p-3 text-xs text-brand-700">
              <p className="font-semibold mb-1">{t('adminGets')}</p>
              <ul className="flex flex-col gap-0.5 list-disc list-inside">
                <li>{t('adminItems.0')}</li>
                <li>{t('adminItems.1')}</li>
                <li>{t('adminItems.2')}</li>
                <li>{t('adminItems.3')}</li>
                <li>{t('adminItems.4')}</li>
              </ul>
            </div>

            {orgType === 'school' && (
              <div className="bg-surface-50 border border-surface-200 rounded p-3 text-xs text-ink-muted">{t('schoolPricingNote')}</div>
            )}

            <button type="submit" disabled={loading} className="btn-primary btn mt-2">
              {loading ? t('settingUp') : t('createSchool')}
            </button>
          </>
        )}
      </form>
    </div>
  )
}
