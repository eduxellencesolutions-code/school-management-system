'use server'

import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

const STAFF_ROLES = ['teacher', 'lecturer', 'assistant', 'principal'] as const
type StaffRole = (typeof STAFF_ROLES)[number]

export interface ChangeRoleResult {
  ok: boolean
  error?: string
  otherPrincipals?: string[]
  profileSynced?: boolean
}

export async function changeStaffRole(input: {
  teacherId: string
  newRole: string
  syncSchoolProfile?: boolean
}): Promise<ChangeRoleResult> {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return { ok: false, error: 'Not signed in' }

  const { data: me } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', user.id)
    .single()

  if (!me?.organization_id || !['admin', 'school_admin'].includes(String(me.role))) {
    return { ok: false, error: 'Only a school administrator can change staff roles' }
  }
  if (!STAFF_ROLES.includes(input.newRole as StaffRole)) {
    return { ok: false, error: 'Invalid role' }
  }
  if (input.teacherId === user.id) {
    return { ok: false, error: 'You cannot change your own role' }
  }

  const db = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const { data: target } = await db
    .from('users')
    .select('id, name, role, organization_id')
    .eq('id', input.teacherId)
    .maybeSingle()

  if (!target || target.organization_id !== me.organization_id) {
    return { ok: false, error: 'Staff member not found in your school' }
  }
  if (!STAFF_ROLES.includes(String(target.role) as StaffRole)) {
    return { ok: false, error: 'The role of this account cannot be changed here' }
  }
  if (target.role === input.newRole) return { ok: true }

  const previousRole = String(target.role)

  const { error: updErr } = await db
    .from('users')
    .update({ role: input.newRole })
    .eq('id', target.id)
    .eq('organization_id', me.organization_id)
  if (updErr) return { ok: false, error: updErr.message }

  const { error: authErr } = await db.auth.admin.updateUserById(target.id, {
    app_metadata: { edux_role: input.newRole, edux_org_id: me.organization_id },
  })
  if (authErr) {
    await db.from('users').update({ role: previousRole }).eq('id', target.id)
    console.error('[changeStaffRole] auth metadata update failed, rolled back:', authErr.message)
    return { ok: false, error: 'Could not update sign-in permissions. No change was made.' }
  }

  let otherPrincipals: string[] = []
  let profileSynced = false
  if (input.newRole === 'principal') {
    const { data: others } = await db
      .from('users')
      .select('name')
      .eq('organization_id', me.organization_id)
      .eq('role', 'principal')
      .neq('id', target.id)
    otherPrincipals = (others ?? []).map(o => String(o.name ?? '')).filter(Boolean)

    if (input.syncSchoolProfile) {
      const { error: orgErr } = await db
        .from('organizations')
        .update({ principal_name: target.name })
        .eq('id', me.organization_id)
      profileSynced = !orgErr
      if (orgErr) console.error('[changeStaffRole] school profile sync failed:', orgErr.message)
    }
  }

  console.info('[changeStaffRole]', JSON.stringify({
    org: me.organization_id, by: user.id, target: target.id, from: previousRole, to: input.newRole, profileSynced,
  }))

  revalidatePath('/settings/teachers')
  revalidatePath('/settings')
  return { ok: true, otherPrincipals, profileSynced }
}
