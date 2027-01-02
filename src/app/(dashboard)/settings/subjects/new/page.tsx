import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createSubject } from '../actions'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getTranslations as getTx } from 'next-intl/server'

// ✅ Force dynamic rendering
export const dynamic = 'force-dynamic'
export const revalidate = 0

interface Props { searchParams: Promise<{ class?: string; error?: string; success?: string }> }

export default async function NewSubjectPage({ searchParams }: Props) {
  const tx = await getTx('auto.dashboardSettingsSubjectsNewPage')
  const params = await searchParams
  const classId = params.class
  const error = params.error
  const success = params.success

  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users').select('organization_id').eq('id', user.id).single()
  const orgId = profile?.organization_id

  // ✅ Build queries based on user type
  let groupsQuery = supabase
    .from('groups')
    .select('id, name')
    .eq('is_active', true)
    .order('name')

  let templatesQuery = supabase
    .from('assessment_templates')
    .select('id, name, is_default')
    .order('name')

  if (orgId) {
    // ✅ Institution: filter by organization_id
    groupsQuery = groupsQuery.eq('organization_id', orgId)
    templatesQuery = templatesQuery.eq('organization_id', orgId)
  } else {
    // ✅ Solo teacher: show ONLY their own classes
    groupsQuery = groupsQuery.eq('instructor_id', user.id)
    // Solo teacher: show templates with organization_id = null OR instructor_id = user.id
    templatesQuery = templatesQuery.is('organization_id', null)
  }

  const [{ data: groups }, { data: templates }] = await Promise.all([
    groupsQuery,
    templatesQuery,
  ])

  // ✅ Also fetch solo teacher templates with instructor_id (if any)
  let soloTemplates: any[] = []
  if (!orgId) {
    const { data: instructorTemplates } = await supabase
      .from('assessment_templates')
      .select('id, name, is_default')
      .eq('instructor_id', user.id)
      .order('name')
    soloTemplates = instructorTemplates || []
  }

  // ✅ Combine templates (deduplicate)
  const allTemplates = [...(templates || [])]
  for (const t of soloTemplates) {
    if (!allTemplates.find(existing => existing.id === t.id)) {
      allTemplates.push(t)
    }
  }

  const defaultTemplate = allTemplates.find(t => t.is_default)

  // ✅ If no classes, show a helpful message
  if (!groups || groups.length === 0) {
    return (
      <div className="flex flex-col gap-6 max-w-xl">
        <div className="flex items-center gap-2 text-sm">
          <Link href="/settings/subjects" className="text-ink-muted hover:text-ink flex items-center gap-1">
            <ArrowLeft size={13} /> {tx('subjects')}
          </Link>
          <span className="text-ink-faint">/</span>
          <span className="text-ink font-medium">{tx('addSubject')}</span>
        </div>

        <div className="card p-8 text-center">
          <h2 className="text-lg font-semibold text-ink mb-2">{tx('noClassesFound')}</h2>
          <p className="text-sm text-ink-muted mb-4">
            {tx('youNeedToCreateA')}
          </p>
          <Link href="/classes/new" className="btn-primary btn">
            {tx('createYourFirstClass')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 max-w-xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/settings/subjects" className="text-ink-muted hover:text-ink flex items-center gap-1">
          <ArrowLeft size={13} /> {tx('subjects')}
        </Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{tx('addSubject')}</span>
      </div>

      <div>
        <h1 className="page-title">{tx('addASubject')}</h1>
        <p className="page-subtitle">{tx('assignItToAClass')}</p>
      </div>

      {/* ✅ Display error message from URL */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-sm text-red-700">{decodeURIComponent(error)}</p>
        </div>
      )}
      
      {/* ✅ Display success message if needed */}
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <p className="text-sm text-green-700">{decodeURIComponent(success)}</p>
        </div>
      )}

      <form action={createSubject} className="card p-5 flex flex-col gap-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">
              {tx('subjectName')} <span className="text-red-500">*</span>
            </label>
            <input
              name="name"
              required
              autoFocus
              placeholder="e.g. Mathematics"
              className="input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1">{tx('subjectCodeOptional')}</label>
            <input
              name="code"
              placeholder="e.g. MTH"
              className="input font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink mb-1">
            {tx('class')} <span className="text-red-500">*</span>
          </label>
          <select name="group_id" required className="input" defaultValue={classId ?? ''}>
            <option value="">{tx('selectAClass')}</option>
            {groups.map(g => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink mb-1">{tx('assessmentTemplate')}</label>
          <select name="template_id" className="input" defaultValue={defaultTemplate?.id ?? ''}>
            <option value="">{tx('noTemplate')}</option>
            {allTemplates.map(t => (
              <option key={t.id} value={t.id}>
                {t.name}{t.is_default ? ' (default)' : ''}
              </option>
            ))}
          </select>
          {allTemplates.length === 0 && (
            <p className="text-xs text-amber-600 mt-1">
              {tx('noTemplatesYet')}{' '}
              <Link href="/settings/templates/new" className="underline">{tx('createOneFirst')}</Link>
            </p>
          )}
          <p className="text-xs text-ink-muted mt-1">
            {tx('templatesDefineScoringComponentsCa1')}
          </p>
        </div>

        <div className="flex gap-2 pt-1">
          <button type="submit" className="btn-primary btn">{tx('addSubject')}</button>
          <Link href="/settings/subjects" className="btn-secondary btn">{tx('cancel')}</Link>
        </div>
      </form>
    </div>
  )
}
