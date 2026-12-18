'use client'

import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

function makeSchema(t: (k: string) => string) {
  return z.object({
    first_name:       z.string().min(1, t('req')),
    last_name:        z.string().min(1, t('req')),
    other_names:      z.string().optional(),
    admission_number: z.string().optional(),
    gender:           z.enum(['M', 'F', 'Other']).optional(),
    date_of_birth:    z.string().optional(),
    guardian_name:    z.string().optional(),
    guardian_phone:   z.string().optional(),
    email:            z.string().email(t('errEmail')).optional().or(z.literal('')),
    group_id:         z.string().min(1, t('req')),
    is_active:        z.boolean(),
  })
}
type FormData = z.infer<ReturnType<typeof makeSchema>>

interface Learner {
  id: string
  first_name: string
  last_name: string
  other_names?: string
  admission_number?: string
  gender?: string
  date_of_birth?: string
  guardian_name?: string
  guardian_phone?: string
  email?: string
  group_id: string
  is_active: boolean
}

interface Props {
  learner: Learner
  groups: { id: string; name: string }[]
}

export default function StudentEditForm({ learner, groups }: Props) {
  const t = useTranslations('stuEdit')
  const supabase = createClient()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState(false)

  const schema = useMemo(() => makeSchema(t), [t])

  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      first_name:       learner.first_name,
      last_name:        learner.last_name,
      other_names:      learner.other_names ?? '',
      admission_number: learner.admission_number ?? '',
      gender:           (learner.gender as 'M' | 'F' | 'Other') ?? undefined,
      date_of_birth:    learner.date_of_birth ?? '',
      guardian_name:    learner.guardian_name ?? '',
      guardian_phone:   learner.guardian_phone ?? '',
      email:            learner.email ?? '',
      group_id:         learner.group_id,
      is_active:        learner.is_active,
    },
  })

  async function onSubmit(data: FormData) {
    setLoading(true)
    const { error } = await supabase
      .from('learners')
      .update({
        first_name:       data.first_name,
        last_name:        data.last_name,
        other_names:      data.other_names || null,
        admission_number: data.admission_number || null,
        gender:           data.gender || null,
        date_of_birth:    data.date_of_birth || null,
        guardian_name:    data.guardian_name || null,
        guardian_phone:   data.guardian_phone || null,
        email:            data.email || null,
        group_id:         data.group_id,
        is_active:        data.is_active,
      })
      .eq('id', learner.id)

    if (error) {
      console.error(error.message)
      toast.error(t('saveFail'))
    } else {
      toast.success(t('updated'))
      setEditing(false)
      router.refresh()
    }
    setLoading(false)
  }

  function cancelEdit() {
    reset()
    setEditing(false)
  }

  return (
    <div className="card">
      <div className="card-header flex items-center justify-between">
        <h2 className="font-semibold text-sm text-ink">{t('title')}</h2>
        {!editing && (
          <button onClick={() => setEditing(true)} className="btn-secondary btn-sm btn">
            {t('edit')}
          </button>
        )}
      </div>

      <div className="card-body">
        {editing ? (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('lastName')} *</label>
                <input className="input" {...register('last_name')} />
                {errors.last_name && <p className="text-xs text-red-500 mt-1">{errors.last_name.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('firstName')} *</label>
                <input className="input" {...register('first_name')} />
                {errors.first_name && <p className="text-xs text-red-500 mt-1">{errors.first_name.message}</p>}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('otherNames')}</label>
              <input className="input" {...register('other_names')} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('adm')}</label>
                <input className="input font-mono" {...register('admission_number')} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('gender')}</label>
                <select className="input" {...register('gender')}>
                  <option value="">{t('notSpec')}</option>
                  <option value="M">{t('male')}</option>
                  <option value="F">{t('female')}</option>
                  <option value="Other">{t('other')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('dob')}</label>
                <input type="date" className="input" {...register('date_of_birth')} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('class')}</label>
                <select className="input" {...register('group_id')}>
                  {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('gName')}</label>
                <input className="input" {...register('guardian_name')} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('gPhone')}</label>
                <input type="tel" className="input" {...register('guardian_phone')} />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1">{t('email')}</label>
              <input type="email" className="input" {...register('email')} />
            </div>

            <div className="flex items-center gap-2">
              <input type="checkbox" id="is_active" {...register('is_active')} className="rounded" />
              <label htmlFor="is_active" className="text-sm text-ink">{t('active')}</label>
            </div>

            <div className="flex gap-2 pt-2 border-t border-surface-200">
              <button type="submit" disabled={loading || !isDirty} className="btn-primary btn">
                {loading ? t('saving') : t('save')}
              </button>
              <button type="button" onClick={cancelEdit} className="btn-secondary btn">
                {t('cancel')}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-2 gap-x-8 gap-y-4">
            {[
              { label: t('lastName'),   value: learner.last_name },
              { label: t('firstName'),  value: learner.first_name },
              { label: t('otherNames'), value: learner.other_names },
              { label: t('adm'),        value: learner.admission_number, mono: true },
              {
                label: t('gender'),
                value: learner.gender === 'M' ? t('male') : learner.gender === 'F' ? t('female') : learner.gender ? t('other') : null,
              },
              { label: t('dob'),        value: learner.date_of_birth },
              { label: t('gName'),      value: learner.guardian_name },
              { label: t('gPhone'),     value: learner.guardian_phone },
              { label: t('email'),      value: learner.email },
            ].map(({ label, value, mono }) => (
              <div key={label}>
                <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider mb-0.5">{label}</p>
                <p className={`text-sm text-ink ${mono ? 'font-mono' : ''}`}>{value || '—'}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
