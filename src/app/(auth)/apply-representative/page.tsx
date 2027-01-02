'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { CountrySelect, StateSelect } from 'react-country-state-city'
import 'react-country-state-city/dist/react-country-state-city.css'
import { useTranslations as useTx } from 'next-intl'

const schema = z.object({
  fullName: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email'),
  phone: z.string().min(7, 'Enter a valid phone number').optional().or(z.literal('')),
})

type FormData = z.infer<typeof schema>

export default function ApplyRepresentativePage() {
  const tx = useTx('auto.authApplyRepresentativePage')
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState<{ referralCode: string } | null>(null)

  const [countryId, setCountryId] = useState<number>(0)
  const [stateId, setStateId] = useState<number>(0)
  const [countryCode, setCountryCode] = useState<string>('')
  const [regionCode, setRegionCode] = useState<string>('')
  const [regionName, setRegionName] = useState<string>('')
  const [locationError, setLocationError] = useState<string | null>(null)

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  async function onSubmit(data: FormData) {
    if (!countryCode || !regionName) {
      setLocationError('Select your country and state/region')
      return
    }
    setLocationError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/representatives/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: data.fullName.trim(),
          email: data.email.trim(),
          phone: data.phone?.trim() || undefined,
          state: regionName,
          countryCode,
          regionCode,
        }),
      })

      const result = await res.json()

      if (!res.ok) {
        if (res.status === 401) {
          toast.error(tx('pleaseSignInFirstThen'))
          router.push('/login?redirect=/apply-representative')
          return
        }
        if (res.status === 409) {
          toast.success(tx('youReAlreadyARepresentative'))
          router.push('/rep')
          return
        }
        throw new Error(result.error || 'Application failed')
      }

      setSubmitted({ referralCode: result.referralCode })
      toast.success(tx('applicationSubmitted'))
    } catch (err: unknown) {
      console.error('Representative application error:', err)
      toast.error(err instanceof Error ? err.message : tx('applicationFailed'))
    } finally {
      setLoading(false)
    }
  }

  if (submitted) {
    return (
      <div className="card p-8 max-w-md mx-auto">
        <h2 className="text-lg font-semibold text-ink mb-1">{tx('youReIn')}</h2>
        <p className="text-sm text-ink-muted mb-6">
          {tx('yourRepresentativeAccountIsReady')}
        </p>

        <div className="bg-brand-50 border border-brand-200 rounded p-3 text-sm text-brand-700 mb-4">
          <p className="font-semibold mb-1">{tx('yourReferralCode')}</p>
          <p className="font-mono text-base">{submitted.referralCode}</p>
        </div>

        <div className="bg-surface-50 border border-surface-200 rounded p-3 text-xs text-ink-muted mb-6">
          {tx('shareThisLink')}{' '}
          <span className="font-mono break-all">
            {tx('httpsResultsEduxellenceOrgSignup')}{submitted.referralCode}
          </span>
        </div>

        <Link href="/rep" className="btn-primary btn w-full text-center">
          {tx('goToMyDashboard')}
        </Link>
      </div>
    )
  }

  return (
    <div className="card p-8 max-w-md mx-auto">
      <h2 className="text-lg font-semibold text-ink mb-1">{tx('becomeARepresentative')}</h2>
      <p className="text-sm text-ink-muted mb-6">
        {tx('earnCommissionByReferringSchools')}
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('fullName')}</label>
          <input type="text" placeholder={tx('amaraOkafor')} className="input" {...register('fullName')} />
          {errors.fullName && <p className="text-xs text-red-500 mt-1">{errors.fullName.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('emailAddress')}</label>
          <input type="email" placeholder="you@example.com" className="input" {...register('email')} />
          {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('phoneNumber')}</label>
          <input type="tel" placeholder="08012345678" className="input" {...register('phone')} />
          {errors.phone && <p className="text-xs text-red-500 mt-1">{errors.phone.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">{tx('country')}</label>
          <CountrySelect
            onChange={(e: any) => {
              setCountryId(e?.id ?? 0)
              setCountryCode(e?.iso2?.toUpperCase() ?? '')
              setStateId(0)
              setRegionCode('')
              setRegionName('')
              setLocationError(null)
            }}
            placeHolder="Select country"
          />
        </div>

        {countryId > 0 && (
          <div>
            <label className="block text-sm font-medium text-ink mb-1">{tx('stateProvinceRegion')}</label>
            <StateSelect
              countryid={countryId}
              onChange={(e: any) => {
                setStateId(e?.id ?? 0)
                const iso = e?.iso2 ? String(e.iso2).toUpperCase() : ''
                setRegionCode(iso ? `${countryCode}-${iso}` : '')
                setRegionName(e?.name ?? '')
                setLocationError(null)
              }}
              placeHolder="Select region"
            />
          </div>
        )}

        {locationError && <p className="text-xs text-red-500">{locationError}</p>}

        <button type="submit" disabled={loading} className="btn-primary btn mt-2">
          {loading ? tx('submitting') : tx('applyNow')}
        </button>
      </form>
    </div>
  )
}