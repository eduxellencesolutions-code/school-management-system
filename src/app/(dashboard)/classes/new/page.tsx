'use client'

import { useMemo, useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslations } from 'next-intl'
import { createClient } from '@/lib/supabase/client'
import { createGroup } from '../actions'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { useTranslations as useTx } from 'next-intl'

function makeSchema(t: (key: string) => string) {
  return z.object({
    name: z.string().min(2, t('errName')),
    code: z.string().optional(),
    type: z.enum(['class', 'course', 'department']),
    session_id: z.string().optional(),
    term_id: z.string().optional(),
    section: z.enum(['nursery', 'primary', 'secondary', '']).optional(),
    school_level: z.enum(['nursery', 'primary', 'jss', 'sss', '']).optional(),
    arm: z.string().optional(),
  })
}
type FormData = z.infer<ReturnType<typeof makeSchema>>

interface SessionOption { id: string; name: string }
interface TermOption { id: string; name: string; session_id: string }
const buildLEVEL_OPTIONS = (tx: (key: any) => string) => ([
  { key: 'nursery', label: tx('nurseryEarlyYears') },
  { key: 'primary', label: tx('primary') },
  { key: 'jss', label: tx('juniorSecondaryJss') },
  { key: 'sss', label: tx('seniorSecondarySss') },
])

export default function NewClassPage() {
  const tx = useTx('auto.dashboardClassesNewPage')
  const LEVEL_OPTIONS = buildLEVEL_OPTIONS(tx)
  const t = useTranslations('newClass')
  const te = useTranslations('actionErr')
  const supabase = createClient()
  const searchParams = useSearchParams()
  const error = searchParams.get('error')
  const success = searchParams.get('success')

  const [sessions, setSessions] = useState<SessionOption[]>([])
  const [terms, setTerms] = useState<TermOption[]>([])
  const [loadingOptions, setLoadingOptions] = useState(true)
  const [levels, setLevels] = useState<string[]>([])
  const [levelsLoaded, setLevelsLoaded] = useState(false)
  const [isSchoolOrg, setIsSchoolOrg] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  function onInvalidSubmit(errs: any) { setFormError('Please check these fields: ' + Object.keys(errs).join(', ')) }

  const schema = useMemo(() => makeSchema(t), [t])
  const { register, handleSubmit, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'class' },
  })

  const selectedSessionId = watch('session_id')

  useEffect(() => {
    async function loadOptions() {
      const { user } = await getAuthenticatedUser(supabase)
      if (!user) return
      const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
      if (profile?.organization_id) {
        const { data: orgRow } = await supabase.from('organizations').select('type').eq('id', profile.organization_id).single()
        setIsSchoolOrg(orgRow?.type === 'school')
        const { data: lv } = await supabase.from('school_levels').select('level_key').eq('organization_id', profile.organization_id).eq('is_active', true)
        setLevels(((lv ?? []) as any[]).map((r) => String(r.level_key)))
        setLevelsLoaded(true)
      }

      const { data: sessionsData } = profile?.organization_id
        ? await supabase.from('academic_sessions').select('id, name').eq('organization_id', profile.organization_id).order('name', { ascending: false })
        : await supabase.from('academic_sessions').select('id, name').eq('instructor_id', user.id).order('name', { ascending: false })

      setSessions(sessionsData ?? [])

      const sessionIds = (sessionsData ?? []).map(s => s.id)
      if (sessionIds.length > 0) {
        const { data: termsData } = await supabase
          .from('terms').select('id, name, session_id').in('session_id', sessionIds).order('name')
        setTerms(termsData ?? [])
      }
      setLoadingOptions(false)
    }
    loadOptions()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const availableTerms = terms.filter(tm => tm.session_id === selectedSessionId)

  // Known error codes are translated; other messages (e.g. plan limits) are shown as received.
  const errorText = error ? (te.has(error) ? te(error) : error) : null

  async function onValidSubmit(data: FormData) {
    if (isSubmitting) return
    setFormError(null)
    setIsSubmitting(true)

    try {
      const fd = new FormData()
      fd.set('name', data.name)
      if (data.code) fd.set('code', data.code)
      fd.set('type', data.type)
      if (data.session_id) fd.set('session_id', data.session_id)
      if (data.term_id) fd.set('term_id', data.term_id)
      if (data.section) fd.set('section', data.section)
      if (data.school_level) fd.set('school_level', data.school_level)
      if (data.arm) fd.set('arm', data.arm)

      // Server action redirects on success
      await createGroup(fd)
    } catch (err) {
      // Server actions throw redirect errors: that's expected
      if (!(err instanceof Error && err.message?.includes('NEXT_REDIRECT'))) {
        console.error('Error creating class:', err); setFormError('Could not create the class: ' + (err instanceof Error ? err.message : 'unknown error'))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const link = (chunks: React.ReactNode) => (
    <Link href="/settings/academic" className="text-brand-500 hover:underline">{chunks}</Link>
  )

  return (
    <div className="max-w-lg">
      <div className="flex items-center gap-2 mb-6">
        <Link href="/classes" className="text-sm text-ink-muted hover:text-ink">{t('crumbClasses')}</Link>
        <span className="text-ink-faint">/</span>
        <span className="text-sm text-ink font-medium">{t('crumb')}</span>
      </div>

      <h1 className="page-title mb-1">{t('title')}</h1>
      <p className="page-subtitle mb-6">{t('sub')}</p>

      {formError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
          <p className="text-sm text-red-700">{formError}</p>
        </div>
      )}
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

      <form id="class-form" onSubmit={handleSubmit(onValidSubmit, onInvalidSubmit)} className="card p-6 flex flex-col gap-4">
        {isSchoolOrg && levelsLoaded && levels.length === 0 && (
          <div className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {tx('yourSchoolLevelsAreNot')} <Link href="/settings/school-levels" className="font-medium underline">{tx('setSchoolLevels')}</Link>{tx('youCanStillCreateThis')}
          </div>
        )}
        {levels.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-ink mb-1">{tx('level')}</label>
            <select className="input" {...register('school_level')}>
              <option value="">{tx('notSet')}</option>
              {LEVEL_OPTIONS.filter((o) => levels.includes(o.key)).map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-ink-faint">{tx('onlyTheLevelsYourSchool')} <Link href="/settings/school-levels" className="underline">{tx('changeSchoolLevels')}</Link></p>
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('name')} <span className="text-red-500">*</span></label>
          <input type="text" placeholder={t('namePh')} className="input" {...register('name')} />
          {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('code')}</label>
          <input type="text" placeholder={t('codePh')} className="input" {...register('code')} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-ink mb-1">{t('section')}</label>
            <select className="input" {...register('section')} disabled={levels.length > 0}>
              <option value="">{t('notSet')}</option>
              <option value="nursery">{t('nursery')}</option>
              <option value="primary">{t('primary')}</option>
              <option value="secondary">{t('secondary')}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-ink mb-1">{t('arm')}</label>
            <input type="text" placeholder={t('armPh')} className="input" {...register('arm')} />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-ink mb-1">{t('type')}</label>
          <select className="input" {...register('type')}>
            <option value="class">{t('typeClass')}</option>
            <option value="course">{t('typeCourse')}</option>
            <option value="department">{t('typeDept')}</option>
          </select>
        </div>

        <div className="border-t border-surface-200 pt-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('period')}</p>
            <Link href="/settings/academic" className="text-xs text-brand-500 hover:underline">{t('manage')}</Link>
          </div>

          {loadingOptions ? (
            <p className="text-xs text-ink-faint">{t('loading')}</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-ink-faint">{t.rich('noSessions', { a: link })}</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-ink mb-1">{t('session')}</label>
                <select className="input" {...register('session_id')}>
                  <option value="">{t('selectSession')}</option>
                  {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-ink mb-1">{t('term')}</label>
                <select className="input" {...register('term_id')} disabled={!selectedSessionId}>
                  <option value="">{selectedSessionId ? t('selectTerm') : t('selectSessionFirst')}</option>
                  {availableTerms.map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-3 pt-2">
          <button type="submit" className="btn-primary btn flex-1" disabled={isSubmitting}>
            {isSubmitting ? t('creating') : t('submit')}
          </button>
          <Link href="/classes" className="btn-secondary btn">{t('cancel')}</Link>
        </div>
      </form>
    </div>
  )
}