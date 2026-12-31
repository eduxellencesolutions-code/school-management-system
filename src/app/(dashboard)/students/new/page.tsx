'use client'

import { useMemo, useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import { createStudent } from '../actions'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { useTranslations as useTx } from 'next-intl'

function makeSchema(t: (key: string) => string) {
  return z.object({
    first_name: z.string().min(1, t('errFirst')),
    last_name: z.string().min(1, t('errLast')),
    other_names: z.string().optional(),
    admission_number: z.string().optional(),
    gender: z.enum(['M', 'F', 'Other']).optional(),
    date_of_birth: z.string().optional(),
    guardian_name: z.string().optional(),
    guardian_phone: z.string().optional(),
    email: z.string().email(t('errEmail')).optional().or(z.literal('')),
    phone: z.string().optional(),
    group_id: z.string().min(1, t('errClass')),
  })
}
type FormData = z.infer<ReturnType<typeof makeSchema>>

interface Group { id: string; name: string }

export default function NewStudentPage() {
  const tx = useTx('auto.dashboardStudentsNewPage')
  const t = useTranslations('studentNew')
  const te = useTranslations('actionErr')
  const searchParams = useSearchParams()
  const supabase = createClient()
  const [groups, setGroups] = useState<Group[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)

  const error = searchParams.get('error')
  const success = searchParams.get('success')
  const errorText = error ? (te.has(error) ? te(error) : error) : null

  const schema = useMemo(() => makeSchema(t), [t])
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { group_id: searchParams.get('class') ?? '' },
  })

  useEffect(() => {
    async function load() {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) return
      const { data: profile } = await supabase
        .from('users').select('organization_id').eq('id', user.id).single()

      // Exclude batch-type groups: batches belong to the training centre flow
      let query = supabase
        .from('groups')
        .select('id, name')
        .eq('is_active', true)
        .neq('type', 'batch')
        .order('name')

      query = profile?.organization_id
        ? query.eq('organization_id', profile.organization_id)
        : query.eq('instructor_id', user.id)

      const { data: grps } = await query
      setGroups(grps ?? [])
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onValidSubmit(data: FormData) {
    if (isSubmitting) return
    setIsSubmitting(true)

    try {
      const fd = new FormData()
      fd.set('first_name', data.first_name)
      fd.set('last_name', data.last_name)
      if (data.other_names) fd.set('other_names', data.other_names)
      if (data.admission_number) fd.set('admission_number', data.admission_number)
      if (data.gender) fd.set('gender', data.gender)
      if (data.date_of_birth) fd.set('date_of_birth', data.date_of_birth)
      if (data.guardian_name) fd.set('guardian_name', data.guardian_name)
      if (data.guardian_phone) fd.set('guardian_phone', data.guardian_phone)
      if (data.email) fd.set('email', data.email)
      fd.set('group_id', data.group_id)

      // Server action redirects on success
      await createStudent(fd)
    } catch (err) {
      if (!(err instanceof Error && err.message?.includes('NEXT_REDIRECT'))) {
        console.error('Error creating student:', err)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const importLink = (chunks: React.ReactNode) => (
    <Link href="/students/import" className="text-brand-500 hover:underline font-medium">{chunks}</Link>
  )

  return (
    <div className="max-w-xl">
      <div className="flex items-center gap-2 mb-6 text-sm">
        <Link href="/students" className="text-ink-muted hover:text-ink">{useTranslations('studentDetail')('crumb')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{t('crumb')}</span>
      </div>

      <h1 className="page-title mb-1">{t('title')}</h1>
      <p className="page-subtitle mb-6">{t.rich('sub', { a: importLink })}</p>

      {errorText && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
          <p className="text-sm text-red-700">{errorText}</p>
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
          <p className="text-sm text-green-700">{success}</p>
        </div>
      )}

      <form onSubmit={handleSubmit(onValidSubmit)} className="flex flex-col gap-6">
        <div className="card p-5 flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-ink">{t('classAssign')}</h2>
          <div>
            <label className="block text-sm font-medium text-ink mb-1">{t('class')} <span className="text-red-500">*</span></label>
            <select className="input" {...register('group_id')}>
              <option value="">{t('selectClass')}</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            {errors.group_id && <p className="text-xs text-red-500 mt-1">{errors.group_id.message}</p>}
          </div>
        </div>

        <div className="card p-5 flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-ink">{t('personal')}</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('lastName')} <span className="text-red-500">*</span></label>
              <input type="text" placeholder={tx('okafor')} className="input" {...register('last_name')} />
              {errors.last_name && <p className="text-xs text-red-500 mt-1">{errors.last_name.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('firstName')} <span className="text-red-500">*</span></label>
              <input type="text" placeholder={tx('amara')} className="input" {...register('first_name')} />
              {errors.first_name && <p className="text-xs text-red-500 mt-1">{errors.first_name.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">{t('otherNames')}</label>
            <input type="text" placeholder={t('otherPh')} className="input" {...register('other_names')} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('admission')}</label>
              <input type="text" placeholder={tx('ss12026001')} className="input font-mono" {...register('admission_number')} />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('gender')}</label>
              <select className="input" {...register('gender')}>
                <option value="">{t('notSpecified')}</option>
                <option value="M">{t('male')}</option>
                <option value="F">{t('female')}</option>
                <option value="Other">{t('other')}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-1">{t('dob')}</label>
            <input type="date" className="input" {...register('date_of_birth')} />
          </div>
        </div>

        <div className="card p-5 flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-ink">{t('guardianTitle')}</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('guardianName')}</label>
              <input type="text" placeholder={tx('mrOkaforJames')} className="input" {...register('guardian_name')} />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink mb-1">{t('guardianPhone')}</label>
              <input type="tel" placeholder="08012345678" className="input" {...register('guardian_phone')} />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-ink mb-1">{t('studentEmail')}</label>
            <input type="email" placeholder="student@example.com" className="input" {...register('email')} />
            {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
          </div>
        </div>

        <div className="flex gap-3">
          <button type="submit" className="btn-primary btn flex-1" disabled={isSubmitting}>
            {isSubmitting ? t('adding') : t('submit')}
          </button>
          <Link href="/students" className="btn-secondary btn">{t('cancel')}</Link>
        </div>
      </form>
    </div>
  )
}