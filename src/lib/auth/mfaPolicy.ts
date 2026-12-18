import type { SupabaseClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'

// Roles that must use an authenticator app. Edit this list to widen the policy.
export const MFA_REQUIRED_ROLES = ['principal'] as const

// Principals activated through a staff invitation must enrol immediately.
// Everyone else in the list is required from MFA_REQUIRED_FROM (ISO date). Unset = not enforced.
export async function enforceMfaForPrivilegedStaff(supabase: SupabaseClient, user: { id: string }) {
  const { data: profile } = await supabase
    .from('users').select('role, invitation_accepted_at').eq('id', user.id).maybeSingle()
  const role = profile?.role as string | undefined
  if (!role || !(MFA_REQUIRED_ROLES as readonly string[]).includes(role)) return

  const fromRaw = process.env.MFA_REQUIRED_FROM
  const from = fromRaw ? new Date(fromRaw).getTime() : NaN
  const invited = !!profile?.invitation_accepted_at
  const enforced = invited || (Number.isFinite(from) && Date.now() >= from)
  if (!enforced) return

  const { data: aal, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error || !aal) return // same fail-open behaviour as the login page on a transient error
  if (aal.currentLevel === 'aal2') return
  if (aal.nextLevel === 'aal2') redirect('/login?reauth=1')
  redirect('/mfa-setup')
}
