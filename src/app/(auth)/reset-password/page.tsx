'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

function makeSchema(t: (key: string) => string) {
  return z.object({
    password: z.string().min(8, t('errPassword')),
    confirmPassword: z.string().min(8, t('errConfirm')),
  }).refine((data) => data.password === data.confirmPassword, {
    message: t('errMismatch'),
    path: ['confirmPassword'],
  })
}

type FormData = z.infer<ReturnType<typeof makeSchema>>

export default function ResetPasswordPage() {
  const t = useTranslations('auth.reset')
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)

  const schema = useMemo(() => makeSchema(t), [t])
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  async function onSubmit(data: FormData) {
    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({
        password: data.password,
      })

      if (error) throw error

      toast.success(t('success'))
      router.push('/dashboard')
    } catch (err: unknown) {
      console.error('Reset password error:', err)
      toast.error(err instanceof Error ? err.message : t('failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="card p-8 max-w-md mx-auto">
      <h2 className="text-lg font-semibold text-ink mb-1">{t('title')}</h2>
      <p className="text-sm text-ink-muted mb-6">{t('sub')}</p>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('newPassword')}</label>
          <input
            type="password"
            placeholder={t('newPlaceholder')}
            className="input"
            {...register('password')}
          />
          {errors.password && (
            <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('confirm')}</label>
          <input
            type="password"
            placeholder={t('confirmPlaceholder')}
            className="input"
            {...register('confirmPassword')}
          />
          {errors.confirmPassword && (
            <p className="text-xs text-red-500 mt-1">{errors.confirmPassword.message}</p>
          )}
        </div>

        <button type="submit" disabled={loading} className="btn-primary btn mt-2">
          {loading ? t('updating') : t('update')}
        </button>

        <p className="text-center text-sm text-ink-muted">
          <Link href="/login" className="text-brand-500 hover:underline">
            {'\u2190'} {t('back')}
          </Link>
        </p>
      </form>
    </div>
  )
}