import { SupabaseClient } from '@supabase/supabase-js'

export type Workspace = {
  type: 'school' | 'solo_teacher' | 'representative' | 'super_admin' | 'staff' | 'student'
  label: string
  sublabel: string
  href: string
}

export async function getUserWorkspaces(
  supabase: SupabaseClient,
  userId: string
): Promise<Workspace[]> {
  const workspaces: Workspace[] = []

  const { data: profile } = await supabase
    .from('users')
    .select('id, role, organization_id')
    .eq('id', userId)
    .maybeSingle()

  // Super admin check first — independent of role/org.
  const { data: isSuperAdmin } = await supabase.rpc('is_super_admin')
  if (isSuperAdmin) {
    workspaces.push({
      type: 'super_admin',
      label: 'Platform Administration',
      sublabel: 'Super Admin',
      href: 'https://admin.eduxellence.org/welcome',
    })
  }

  // Platform staff workspace — active platform_staff row is the source of truth.
  // A person can legitimately hold this alongside a school/rep role (e.g. a
  // teacher who is also an Operations Manager on the platform side).
  if (!isSuperAdmin) {
    const { data: staffRow } = await supabase
      .from('platform_staff')
      .select('id, status, platform_roles(name)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle()

    if (staffRow) {
      const roleName = (staffRow as { platform_roles?: { name?: string } }).platform_roles?.name
      workspaces.push({
        type: 'staff',
        label: 'Platform Administration',
        sublabel: roleName ?? 'Platform Staff',
        href: 'https://admin.eduxellence.org/welcome',
      })
    }
  }

  // Representative workspace — presence of a representatives row is the source of truth,
  // not the users.role value (role is just a hint used at signup time).
  // Retained even after staff promotion so commission history stays viewable.
  const { data: rep } = await supabase
    .from('representatives')
    .select('id, region_name, country_code')
    .eq('user_id', userId)
    .maybeSingle()
  if (rep) {
    const locationParts = [rep.region_name, rep.country_code].filter(Boolean)
    workspaces.push({
      type: 'representative',
      label: 'Representative Portal',
      sublabel: locationParts.length > 0 ? `${locationParts.join(', ')} territory` : 'Representative',
      href: '/rep',
    })
  }

  // School/Teacher workspace — legitimate only if there's real org context,
  // or the user owns at least one class directly (solo teacher pattern).
  // Split into two distinct workspace types so the selector can be explicit
  // about which dashboard a person is entering.
  if (profile?.organization_id) {
    const { data: org } = await supabase
      .from('organizations')
      .select('name')
      .eq('id', profile.organization_id)
      .maybeSingle()
    workspaces.push({
      type: 'school',
      label: org?.name ?? 'Institution Dashboard',
      sublabel: 'Institution Dashboard',
      href: '/dashboard',
    })
  } else if (profile && profile.role !== 'representative') {
    // Role alone identifies this workspace — zero classes doesn't disqualify
    // a brand-new solo teacher from owning it.
    if (profile.role === 'teacher') {
      workspaces.push({
        type: 'solo_teacher',
        label: 'My Teaching Workspace',
        sublabel: 'Solo Teacher Dashboard',
        href: '/dashboard',
      })
    }
  }
  // Student portal workspace: an activated learner account.
  const { data: learnerId } = await supabase.rpc('get_my_learner_id')
  if (learnerId) {
    workspaces.push({
      type: 'student',
      label: 'Student Portal',
      sublabel: 'Results and course registration',
      href: '/student',
    })
  }


  return workspaces
}