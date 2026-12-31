import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import TeacherForm from '@/components/settings/TeacherForm'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export default async function NewTeacherPage() {
  const t = await getTranslations('newTeacher')
  const supabase = await createClient()
  const { user: authUser } = await getAuthenticatedUser(supabase)
  if (!authUser) redirect('/login')

  const { data: profile } = await supabase
    .from('users').select('organization_id').eq('id', authUser.id).single()

  if (!profile?.organization_id) redirect('/dashboard')

  const { data: classes } = await supabase
    .from('groups')
    .select('id, name')
    .eq('organization_id', profile.organization_id)
    .eq('is_active', true)
    .order('name')

  const { data: subjects } = await supabase
    .from('subjects')
    .select('id, name, group_id, group:groups(name)')
    .eq('organization_id', profile.organization_id)
    .eq('is_active', true)
    .order('name')

  // Transform group array to single object
  const transformedSubjects = (subjects || []).map(s => ({
    ...s,
    group: Array.isArray(s.group) ? (s.group[0] ?? null) : s.group,
  }))

  // ✅ Role options for the dropdown
  const roleOptions = [
    { value: 'teacher', label: t('roleTeacher') },
    { value: 'class_teacher', label: t('roleClassTeacher') },
    { value: 'principal', label: t('rolePrincipal') },
  ]

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/settings/teachers" className="text-ink-muted hover:text-ink flex items-center gap-1">
          <ArrowLeft size={13} /> {t('teachersCrumb')}
        </Link>
        <span className="text-ink-faint">/</span>
        <span className="text-ink font-medium">{t('addTeacherCrumb')}</span>
      </div>
      <div>
        <h1 className="page-title">{t('title')}</h1>
        <p className="page-subtitle">
          {t('subtitle')}
        </p>
      </div>
      <TeacherForm
        classes={classes || []}
        subjects={transformedSubjects}
        orgId={profile.organization_id}
        roleOptions={roleOptions}
      />
    </div>
  )
}