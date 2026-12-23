import { createClient } from '@supabase/supabase-js'

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

export async function signSignaturePath(path: string | null | undefined, seconds = 3600): Promise<string | undefined> {
  if (!path) return undefined
  if (/^https?:\/\//i.test(path)) return path
  const { data } = await adminClient().storage.from('signatures').createSignedUrl(path, seconds)
  return data?.signedUrl ?? undefined
}

export async function getPrincipalSignatory(orgId: string | null | undefined): Promise<{ name?: string; signatureUrl?: string }> {
  if (!orgId) return {}
  const db = adminClient()
  const { data: org } = await db
    .from('organizations')
    .select('id, principal_signatory_user_id, principal_signature_url')
    .eq('id', orgId)
    .maybeSingle()
  if (!org) return {}
  if (org.principal_signatory_user_id) {
    const { data: u } = await db
      .from('users')
      .select('name, signature_url, organization_id')
      .eq('id', org.principal_signatory_user_id)
      .maybeSingle()
    if (u && u.organization_id === orgId) {
      return { name: u.name ?? undefined, signatureUrl: await signSignaturePath(u.signature_url) }
    }
  }
  return { signatureUrl: await signSignaturePath(org.principal_signature_url) }
}

export async function getClassTeacherSignatory(groupId: string | null | undefined): Promise<{ name?: string; signatureUrl?: string }> {
  if (!groupId) return {}
  const db = adminClient()
  const { data: a } = await db
    .from('teacher_assignments')
    .select('teacher_id')
    .eq('class_id', groupId)
    .eq('role', 'class_teacher')
    .eq('is_active', true)
    .limit(1)
    .maybeSingle()
  if (!a?.teacher_id) return {}
  const { data: u } = await db.from('users').select('name, signature_url').eq('id', a.teacher_id).maybeSingle()
  if (!u) return {}
  return { name: u.name ?? undefined, signatureUrl: await signSignaturePath(u.signature_url) }
}