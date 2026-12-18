'use server'
// FILE: src/app/(dashboard)/settings/website/actions.ts
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { sanitizeContent } from '@/lib/site/sanitize'

type Result = { ok: true } | { ok: false; error: string }

const TEMPLATES = ['modern']
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function context() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (!profile?.organization_id) return null
  return { supabase, orgId: profile.organization_id as string }
}

export async function saveDraft(templateKey: string, content: unknown): Promise<Result> {
  const ctx = await context()
  if (!ctx) return { ok: false, error: 'Please sign in again.' }
  if (!TEMPLATES.includes(templateKey)) return { ok: false, error: 'Unknown template.' }
  const clean = sanitizeContent(content, ctx.orgId)
  const { error } = await ctx.supabase.rpc('save_school_site_draft', { p_template_key: templateKey, p_content: clean })
  if (error) return { ok: false, error: error.message }
  revalidatePath('/settings/website')
  return { ok: true }
}

export async function publishSite(): Promise<Result> {
  const ctx = await context()
  if (!ctx) return { ok: false, error: 'Please sign in again.' }
  const { error } = await ctx.supabase.rpc('publish_school_site')
  if (error) return { ok: false, error: error.message }
  revalidatePath('/settings/website')
  return { ok: true }
}

export async function unpublishSite(): Promise<Result> {
  const ctx = await context()
  if (!ctx) return { ok: false, error: 'Please sign in again.' }
  const { error } = await ctx.supabase.rpc('unpublish_school_site')
  if (error) return { ok: false, error: error.message }
  revalidatePath('/settings/website')
  return { ok: true }
}

export async function restoreVersion(versionId: string): Promise<Result> {
  if (!UUID_RE.test(versionId)) return { ok: false, error: 'Invalid version.' }
  const ctx = await context()
  if (!ctx) return { ok: false, error: 'Please sign in again.' }
  const { error } = await ctx.supabase.rpc('restore_school_site_version', { p_version_id: versionId })
  if (error) return { ok: false, error: error.message }
  revalidatePath('/settings/website')
  return { ok: true }
}
