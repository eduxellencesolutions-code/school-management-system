// FILE: src/app/(dashboard)/courses/actions.ts
'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export async function createCourse(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user!.id).single()
  if (!profile?.organization_id) redirect('/courses/new?error=' + encodeURIComponent('No organization found'))

  const groupId = formData.get('group_id') as string
  const name = formData.get('name') as string
  const code = (formData.get('code') as string) || null
  const creditUnit = Number(formData.get('credit_unit'))
  const rawType = (formData.get('course_type') as string) || 'core'
  // Registration treats 'core' as the compulsory type, so compulsory is stored as core.
  const courseType = rawType === 'compulsory' ? 'core' : rawType
  const instructorId = (formData.get('instructor_id') as string) || null
  const prerequisiteSubjectId = (formData.get('prerequisite_subject_id') as string) || null
  const description = (formData.get('description') as string) || null

  const { data: template, error: templateError } = await supabase
    .from('assessment_templates')
    .insert({ organization_id: profile!.organization_id, name: `${name} - CA/Exam`, is_default: false, created_by: user!.id })
    .select('id').single()

  if (templateError || !template) redirect('/courses/new?error=' + encodeURIComponent(templateError?.message ?? 'Could not create assessment template'))

  const { error: componentError } = await supabase
    .from('assessment_components')
    .insert([
      { template_id: template!.id, name: 'CA', max_score: 30, sequence: 1 },
      { template_id: template!.id, name: 'Exam', max_score: 70, sequence: 2 },
    ])

  if (componentError) redirect('/courses/new?error=' + encodeURIComponent(componentError.message))

  const { data: subject, error } = await supabase.from('subjects').insert({
    organization_id: profile!.organization_id,
    group_id: groupId, name, code,
    credit_unit: creditUnit, course_type: courseType,
    prerequisite_subject_id: prerequisiteSubjectId, description,
    template_id: template!.id,
    instructor_id: instructorId,
  }).select('id').single()

  if (error || !subject) redirect('/courses/new?error=' + encodeURIComponent(error?.message ?? 'Could not create the course'))

  // Link the offering to its curriculum so student course registration can find it.
  let note = ''
  const { data: link, error: linkError } = await supabase.rpc('link_offering_to_curriculum', { p_subject_id: subject!.id, p_semester: null })
  if (linkError) note = ' (not linked to a curriculum: ' + linkError.message + ')'
  else if (link && link.linked === false) {
    const why: Record<string, string> = {
      no_programme: 'the cohort has no programme or level',
      no_version: 'no approved curriculum version is mapped to this programme and entry session',
      ambiguous: 'several curricula match; the cohort needs a term so the semester is known',
    }
    note = ' (not linked to a curriculum yet: ' + (why[link.status as string] ?? 'see Registry setup') + ')'
  }
  redirect(`/courses?group_id=${groupId}&success=` + encodeURIComponent('Course created' + note))
}
