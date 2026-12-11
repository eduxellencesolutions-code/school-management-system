'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'
import { createClient } from '@/lib/supabase/client'

export default function ForgotPasswordPage() {
  const t = useTranslations('auth.forgot')
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | undefined>()
  const captcha = useRef<TurnstileInstance>(null)
  const { register, handleSubmit } = useForm<{ email: string }>()

  async function onSubmit({ email }: { email: string }) {
    setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
      // TODO: re-enable CAPTCHA before production
      // captchaToken,
    })

    // Tokens are single-use, so always reset after an attempt
    captcha.current?.reset()
    setCaptchaToken(undefined)

    if (error) { toast.error(error.message); setLoading(false); return }
    setSent(true)
  }

  return (
    <div className="card p-8">
      {sent ? (
        <div className="text-center">
          <div className="text-4xl mb-4">{'\uD83D\uDCEC'}</div>
          <h2 className="text-lg font-semibold text-ink mb-2">{t('checkEmail')}</h2>
          <p className="text-sm text-ink-muted mb-6">{t('sentBody')}</p>
          <Link href="/login" className="btn-secondary btn">{t('backToSignIn')}</Link>
        </div>
      ) : (
        <>
          <h2 className="text-lg font-semibold text-ink mb-1">{t('title')}</h2>
          <p className="text-sm text-ink-muted mb-6">{t('sub')}</p>
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <input type="email" placeholder="you@school.com" className="input" {...register('email', { required: true })} />
            {/* TODO: re-enable CAPTCHA before production
            <Turnstile
              ref={captcha}
              siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!}
              onSuccess={setCaptchaToken}
              onExpire={() => setCaptchaToken(undefined)}
            />
            */}
            <button type="submit" disabled={loading} className="btn-primary btn">
              {loading ? t('sending') : t('send')}
            </button>
            <Link href="/login" className="text-center text-sm text-ink-muted hover:text-ink">
              {'\u2190'} {t('backToSignIn')}
            </Link>
          </form>
        </>
      )}
    </div>
  )
}
