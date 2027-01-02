'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { createClient } from '@/lib/supabase/client'
import { Eye, EyeOff } from 'lucide-react'
import MFAChallenge from '@/components/auth/MFAChallenge'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

function makeSchema(t: (key: string) => string) {
  return z.object({
    email:    z.string().email(t('invalidEmail')),
    password: z.string().min(6, t('passwordMin')),
  })
}
type FormData = z.infer<ReturnType<typeof makeSchema>>

export default function LoginPage() {
  const t = useTranslations('auth.login')
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | undefined>()
  const captcha = useRef<TurnstileInstance>(null)

  const schema = useMemo(() => makeSchema(t), [t])
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  async function afterFullyAuthenticated() {
    toast.success(t('welcomeBack'))
    await new Promise(resolve => setTimeout(resolve, 500))
    router.refresh()

    const homeRes = await fetch('/api/personal/home').then(r => r.json()).catch(() => ({ href: null }))
    if (homeRes?.href) { router.push(homeRes.href); return }

    const meRes = await fetch('/api/workspaces')
    const { workspaces } = await meRes.json()

    if (!workspaces || workspaces.length === 0) {
      router.push('/dashboard')
    } else if (workspaces.length === 1) {
      router.push(workspaces[0].href)
    } else {
      router.push('/workspaces')
    }
  }

  async function onSubmit(data: FormData) {
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: data.email.trim(),
        password: data.password,
        // TODO: re-enable CAPTCHA before production
        // options: { captchaToken },
      })

      // Tokens are single-use, so always reset after an attempt
      captcha.current?.reset()
      setCaptchaToken(undefined)

      if (error) {
        // Record failed login attempt (fire-and-forget)
        fetch('/api/auth/record-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: data.email.trim(), success: false }),
        }).catch(() => {})

        if (error.message.includes('Email not confirmed')) {
          toast.error(t('confirmEmail'))
        } else {
          toast.error(error.message)
        }
        setLoading(false)
        return
      }

      // Record successful login attempt
      const { user } = await getAuthenticatedUser(supabase)
      fetch('/api/auth/record-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user?.id, success: true }),
      }).catch(() => {})

      // Check if this account needs a 2FA step before granting full access
      const { data: aal, error: aalError } =
        await supabase.auth.mfa.getAuthenticatorAssuranceLevel()

      if (aalError) {
        console.error('AAL check failed:', aalError.message)
        // Fail open here (don't block login on a transient AAL check error);
        // the super-admin layout gate still protects sensitive routes.
        await afterFullyAuthenticated()
        return
      }

      if (aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
        const { data: factorsData } = await supabase.auth.mfa.listFactors()
        const totpFactor = factorsData?.totp.find(f => f.status === 'verified')
        if (totpFactor) {
          setMfaFactorId(totpFactor.id)
          setLoading(false)
          return
        }
      }

      await afterFullyAuthenticated()
    } catch (err) {
      console.error('Login error:', err)
      captcha.current?.reset()
      setCaptchaToken(undefined)
      toast.error(t('somethingWrong'))
      setLoading(false)
    }
  }

  if (mfaFactorId) {
    return (
      <MFAChallenge
        factorId={mfaFactorId}
        onVerified={afterFullyAuthenticated}
      />
    )
  }

  return (
    <div className="card p-8 max-w-md mx-auto">
      <h2 className="text-lg font-semibold text-ink mb-1">{t('title')}</h2>
      <p className="text-sm text-ink-muted mb-2">
        {t('haveInviteCode')}{' '}
        <Link href="/staff/activate" className="text-brand-500 hover:underline font-medium">
          {t('activateStaff')}
        </Link>
      </p>
      <p className="text-sm text-ink-muted mb-6">
        {t('noAccount')}{' '}
        <Link href="/signup" className="text-brand-500 hover:underline font-medium">
          {t('createFree')}
        </Link>
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('email')}</label>
          <input
            type="email"
            placeholder="you@school.com"
            className="input"
            {...register('email')}
          />
          {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-medium text-ink">{t('password')}</label>
            <Link href="/forgot-password" className="text-xs text-brand-500 hover:underline">
              {t('forgot')}
            </Link>
          </div>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder={'\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022'}
              className="input pr-10"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink transition-colors"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
        </div>

        {/* TODO: re-enable CAPTCHA before production
        <Turnstile
          ref={captcha}
          siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!}
          onSuccess={setCaptchaToken}
          onExpire={() => setCaptchaToken(undefined)}
        />
        */}

        <button type="submit" disabled={loading} className="btn-primary btn mt-2">
          {loading ? t('signingIn') : t('signIn')}
        </button>
      </form>
    </div>
  )
}
