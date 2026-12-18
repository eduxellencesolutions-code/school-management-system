'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { isRedirectError } from 'next/dist/client/components/redirect-error'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export async function deleteStudent(formData: FormData) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const id = formData.get('id') as string
  if (!id) {
    redirect('/students?error=no_id')
  }

  try {
    const { data: existing } = await supabase
      .from('learners').select('id, status').eq('id', id).maybeSingle()

    if (!existing) redirect('/students?error=not_found')
    if (existing.status === 'archived') redirect('/students?success=deleted')

    // Soft-delete only: scores, reports, attendance, fee accounts, and
    // parent links are never touched, so all history stays intact. This
    // replaces the previous hard delete entirely — nothing under this
    // learner_id is deleted anymore.
    const { error: archiveError } = await supabase
      .from('learners')
      .update({
        status: 'archived',
        is_active: false,
        status_reason: 'Removed via student list',
        status_effective_date: new Date().toISOString().split('T')[0],
        status_changed_by: user.id,
        status_changed_at: new Date().toISOString(),
      })
      .eq('id', id)

    if (archiveError) {
      console.error('Error archiving student:', archiveError)
      redirect('/students?error=delete_failed')
    }

    await supabase.from('audit_logs').insert({
      user_id: user.id,
      action: 'student_archived',
      table_name: 'learners',
      record_id: id,
      new_data: { status: 'archived' },
    })

    revalidatePath('/students')
    redirect('/students?success=deleted')
  } catch (error) {
    if (isRedirectError(error)) {
      throw error
    }
    console.error('Unexpected error archiving student:', error)
    redirect('/students?error=unexpected')
  }
}

// Full lifecycle action — withdraw/transfer/graduate/suspend with reason
// and effective date, per the approved student-lifecycle requirement.
// Separate from deleteStudent (which is the "remove from list" quick-action);
// this is the deliberate status-change path with full context.
export async function updateStudentStatus(formData: FormData) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const id = formData.get('id') as string
  const status = formData.get('status') as string
  const reason = (formData.get('reason') as string)?.trim() || null
  const effectiveDate = (formData.get('effective_date') as string) || new Date().toISOString().split('T')[0]
  const destinationSchool = (formData.get('destination_school') as string)?.trim() || null

  const validStatuses = ['active', 'withdrawn', 'transferred', 'graduated', 'suspended']
  if (!id || !validStatuses.includes(status)) {
    redirect(`/students/${id}?error=invalid_status`)
  }

  const { data: existing } = await supabase
    .from('learners').select('id, status').eq('id', id).maybeSingle()
  if (!existing) redirect('/students?error=not_found')

  const { error } = await supabase
    .from('learners')
    .update({
      status,
      is_active: status === 'active',
      status_reason: reason,
      status_effective_date: effectiveDate,
      status_changed_by: user.id,
      status_changed_at: new Date().toISOString(),
      destination_school: status === 'transferred' ? destinationSchool : null,
    })
    .eq('id', id)

  if (error) {
    console.error('Error updating student status:', error)
    redirect(`/students/${id}?error=status_update_failed`)
  }

  await supabase.from('audit_logs').insert({
    user_id: user.id,
    action: 'student_status_changed',
    table_name: 'learners',
    record_id: id,
    new_data: { previous_status: existing.status, new_status: status, reason, effective_date: effectiveDate },
  })

  revalidatePath('/students')
  revalidatePath(`/students/${id}`)
  redirect(`/students/${id}?success=status_updated`)
}

// ✅ NEW: Create a single student
export async function createStudent(formData: FormData) {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users').select('organization_id').eq('id', user.id).single()

  const groupId = formData.get('group_id') as string
  const firstName = formData.get('first_name') as string
  const lastName = formData.get('last_name') as string

  if (!groupId) redirect('/students/new?error=no_class')
  if (!firstName?.trim() || !lastName?.trim()) redirect('/students/new?error=missing_name')

  const { error } = await supabase.from('learners').insert({
    organization_id: profile?.organization_id ?? null,
    group_id: groupId,
    first_name: firstName.trim(),
    last_name: lastName.trim(),
    other_names: (formData.get('other_names') as string)?.trim() || null,
    admission_number: (formData.get('admission_number') as string)?.trim() || null,
    gender: (formData.get('gender') as string) || null,
    date_of_birth: (formData.get('date_of_birth') as string) || null,
    guardian_name: (formData.get('guardian_name') as string)?.trim() || null,
    guardian_phone: (formData.get('guardian_phone') as string)?.trim() || null,
    email: (formData.get('email') as string)?.trim() || null,
    phone: (formData.get('phone') as string)?.trim() || null,
    enrollment_date: new Date().toISOString().split('T')[0],
    is_active: true,
  })

  if (error) {
    console.error('Error creating student:', error)
    if (error.code === '23505') redirect('/students/new?error=adm_exists')
    redirect('/students/new?error=add_failed')
  }

  revalidatePath('/students')
  redirect(`/students?class=${groupId}&success=added`)
}
