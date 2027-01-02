import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { sanitizeContent } from '@/lib/site/sanitize'
import { DEFAULT_ROLES, buildWebsiteDraft, cleanProfilePatch, subdomainCandidates } from '@/lib/ai-setup/tasks/helpers'

export const dynamic = 'force-dynamic'

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status })

export async function POST(req: Request) {
  const supabase = await createClient()
  const db = supabase as any
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) return fail('Please sign in again.', 401)

  const { data: me } = await db.from('users').select('organization_id, role').eq('id', user.id).single()
  const orgId = me?.organization_id as string | undefined
  const role = String(me?.role ?? '')
  if (!orgId) return fail('No institution found for this account.')
  const isAdmin = role === 'admin'
  if (!isAdmin && role !== 'school_admin') return fail('Only an institution administrator can do this.', 403)

  const body: any = await req.json().catch(() => ({}))
  const task = String(body?.task ?? '')
  const mode = String(body?.mode ?? 'preview')
  const params: Record<string, any> = body?.params && typeof body.params === 'object' ? body.params : {}
  if (mode === 'apply' && body?.confirm !== true) return fail('Please confirm before applying.')

  try {
    if (task === 'prefill') {
      const { data: s } = await db.from('ai_setup_sessions').select('progress').eq('owner_user_id', user.id)
        .in('status', ['interviewing', 'plan_ready']).order('updated_at', { ascending: false }).limit(1)
      return NextResponse.json({ ok: true, extras: s?.[0]?.progress?.conversation?.extras ?? {} })
    }

    if (task === 'domain') {
      if (!isAdmin) return fail('Only the main administrator can set up the web address.', 403)
      const { data: active } = await db.from('organization_domains').select('hostname').not('activated_at', 'is', null).is('deactivated_at', null).limit(1)
      if (active && active.length > 0) return NextResponse.json({ ok: true, status: 'already_done', hostname: active[0].hostname })

      if (mode === 'suggest') {
        const { data: org } = await db.from('organizations').select('name, school_name').eq('id', orgId).single()
        const names = subdomainCandidates(String(org?.school_name || org?.name || ''))
        const available: string[] = []
        for (const n of names) {
          if (available.length >= 4) break
          const host = `${n}.eduxellence.org`
          const { data } = await db.rpc('ai_apply_domain', { p_hostname: host, p_dry_run: true })
          if (data?.status === 'created') available.push(host)
        }
        return NextResponse.json({ ok: true, status: 'suggested', available })
      }
      const host = String(params.hostname ?? '').trim().toLowerCase()
      const { data, error } = await db.rpc('ai_apply_domain', { p_hostname: host, p_dry_run: mode !== 'apply' })
      if (error) return fail(error.message)
      return NextResponse.json({ ok: true, ...data })
    }

    if (task === 'roles') {
      if (!isAdmin) return fail('Only the main administrator can set up roles.', 403)
      const { data: o } = await db.from('organizations').select('type').eq('id', orgId).single()
      if (String(o?.type) === 'university') return fail('Roles for a university are set up on the Institutional roles page.')
      if (mode === 'apply') {
        const { error } = await db.rpc('seed_default_school_roles', { p_org_id: orgId, p_created_by: user.id })
        if (error) return fail(error.message)
        return NextResponse.json({ ok: true, status: 'applied' })
      }
      const { data: existing } = await db.from('school_roles').select('name').eq('organization_id', orgId)
      const have = new Set((existing ?? []).map((r: any) => String(r.name)))
      return NextResponse.json({ ok: true, status: 'preview', existing: [...have], recommended: DEFAULT_ROLES.map((r) => ({ ...r, exists: have.has(r.name) })) })
    }

    if (task === 'profile') {
      const { patch, errors } = cleanProfilePatch(params)
      if (errors.length) return fail(errors.join(' '))
      const keys = Object.keys(patch)
      if (keys.length === 0) return fail('Nothing to change.')
      const { data: cur } = await db.from('organizations').select('school_name, motto, address, phone, email, website, established_year, principal_name, principal_title, colors').eq('id', orgId).single()
      const changes = keys.map((k) => ({ field: k, from: cur?.[k] ?? null, to: patch[k] })).filter((c) => JSON.stringify(c.from) !== JSON.stringify(c.to))
      if (mode === 'apply') {
        const { error } = await db.rpc('update_organization_profile', { p_patch: patch })
        if (error) return fail(error.message)
        return NextResponse.json({ ok: true, status: 'applied', changes })
      }
      return NextResponse.json({ ok: true, status: 'preview', changes })
    }

    if (task === 'website') {
      const { data: allowed } = await db.rpc('can_manage_website')
      if (!allowed) return fail('You are not allowed to manage the website.', 403)
      const [{ data: site }, { data: org }] = await Promise.all([
        db.from('school_sites').select('template_key, draft_content').eq('organization_id', orgId).maybeSingle(),
        db.from('organizations').select('name, school_name, motto, address, phone, email, contact_phone, contact_email, colors').eq('id', orgId).single(),
      ])
      const { content, changes } = buildWebsiteDraft(site?.draft_content, org ?? {}, {
        welcomeBody: params.welcomeBody, welcomeAuthor: params.welcomeAuthor, welcomeRole: params.welcomeRole,
        social: params.social && typeof params.social === 'object' ? params.social : undefined,
      })
      if (mode === 'apply') {
        if (changes.length === 0) return NextResponse.json({ ok: true, status: 'nothing_to_change', changes })
        const clean = sanitizeContent(content, orgId)
        const { error } = await db.rpc('save_school_site_draft', { p_template_key: site?.template_key || 'modern', p_content: clean })
        if (error) return fail(error.message)
        return NextResponse.json({ ok: true, status: 'applied', changes })
      }
      return NextResponse.json({ ok: true, status: 'preview', changes })
    }

    return fail('Unknown task.')
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Something went wrong.', 500)
  }
}
