'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { canCreateAcademicSession, AccountRef } from '@/lib/plans/gating'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { isRedirectError } from 'next/dist/client/components/redirect-error'

async function getContext() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users').select('organization_id, role').eq('id', user.id).single()

  const isAdmin = profile?.role === 'admin' || profile?.role === 'school_admin'
  if (profile?.organization_id && !isAdmin) redirect('/settings/academic')

  return { user, orgId: profile?.organization_id ?? null }
}

// Fetches the current subscription_plan for whoever is acting —
// org-level plan for institutions, user-level plan for solo teachers.
async function getActingPlan(userId: string, orgId: string | null): Promise<{ plan: string; ref: AccountRef }> {
  const supabase = await createClient()
  if (orgId) {
    const { data } = await supabase.from('organizations').select('subscription_plan').eq('id', orgId).single()
    return { plan: data?.subscription_plan ?? 'free', ref: { type: 'org', orgId } }
  }
  const { data } = await supabase.from('users').select('subscription_plan').eq('id', userId).single()
  return { plan: data?.subscription_plan ?? 'free', ref: { type: 'solo', userId } }
}

const enc = encodeURIComponent
const CLOSED = ['closed', 'archived']

async function archiveGate(supabase: any, orgId: string | null, userId: string, termId: string): Promise<{ ok: true } | { ok: false; to: string }> {
  const { data: term } = await supabase.from('terms').select('status').eq('id', termId).maybeSingle()
  if (!term) return { ok: false, to: '/settings/academic?err=' + enc('Period not found.') }
  if (CLOSED.includes(String(term.status ?? ''))) return { ok: true }
  const currentId = orgId
    ? (await supabase.from('organizations').select('current_term_id').eq('id', orgId).single()).data?.current_term_id
    : (await supabase.from('users').select('current_term_id').eq('id', userId).single()).data?.current_term_id
  if (termId === currentId) return { ok: false, to: orgId ? '/term-closure' : `/archive/term/${termId}/close` }
  const [{ count: sc }, { count: rp }] = await Promise.all([
    supabase.from('scores').select('id', { count: 'exact', head: true }).eq('term_id', termId),
    supabase.from('reports').select('id', { count: 'exact', head: true }).eq('term_id', termId),
  ])
  if ((sc ?? 0) > 0 || (rp ?? 0) > 0) {
    return { ok: false, to: '/settings/academic?err=' + enc('This period has academic records. It can only be archived after it is closed through the academic lifecycle wizard.') }
  }
  return { ok: true }
}

export async function createSession(formData: FormData): Promise<void> {
  try {
    const { user, orgId } = await getContext()
    const supabase = await createClient()

    const name = (formData.get('name') as string)?.trim()
    if (!name) {
      redirect('/settings/academic?err=' + encodeURIComponent('Enter a session name.'))
      return
    }
    const expected = Number(formData.get('expected_periods'))
    if (!Number.isInteger(expected) || expected < 1 || expected > 12) {
      redirect('/settings/academic?err=' + enc('Choose how many terms or semesters this session has.'))
      return
    }

    const { plan, ref } = await getActingPlan(user.id, orgId)
    const gate = await canCreateAcademicSession(plan, ref)
    if (!gate.allowed) {
      console.error('Session limit gate blocked creation:', gate.reason)
      redirect('/settings/academic?err=' + encodeURIComponent(String(gate.reason ?? 'Your plan does not allow more sessions.')))
      return
    }

    const { error } = await supabase.from('academic_sessions').insert({
      organization_id: orgId,
      instructor_id: orgId ? null : user.id,
      campus_id: String(formData.get('campus_id') ?? '') || null,
      name,
      is_active: true,
      expected_periods: expected,
    } as any)

    if (error) {
      console.error('Error creating session:', error)
      redirect('/settings/academic?err=' + encodeURIComponent('Could not create the session: ' + error.message))
      return
    }

    console.log('Session created successfully')
    revalidatePath('/settings/academic')
  } catch (error: any) {
    if (isRedirectError(error)) throw error
    console.error('Create session error:', error)
  }
}

export async function createTerm(formData: FormData): Promise<void> {
  try {
    const { user, orgId } = await getContext()
    const supabase = await createClient()

    const sessionId = formData.get('session_id') as string
    const name = (formData.get('name') as string)?.trim()
    const startDate = (formData.get('start_date') as string) || null
    const endDate = (formData.get('end_date') as string) || null

    if (!sessionId) {
      redirect('/settings/academic?err=' + encodeURIComponent('Choose a session first.'))
      return
    }
    if (!name) {
      redirect('/settings/academic?err=' + encodeURIComponent('Enter a term name.'))
      return
    }
    if (!startDate) {
      redirect('/settings/academic?err=' + encodeURIComponent('Enter the term start date.'))
      return
    }
    if (!endDate) {
      redirect('/settings/academic?err=' + encodeURIComponent('Enter the term end date.'))
      return
    }
    if (endDate < startDate) {
      redirect('/settings/academic?err=' + encodeURIComponent('The end date is before the start date.'))
      return
    }
    const { data: siblings } = await supabase.from('terms').select('name, start_date, end_date').eq('session_id', sessionId).or('status.is.null,status.neq.archived')
    const clash = (siblings ?? []).find((x: any) => x.start_date && x.end_date && x.start_date <= endDate && x.end_date >= startDate)
    if (clash) {
      redirect('/settings/academic?err=' + encodeURIComponent(`These dates overlap ${clash.name}.`))
      return
    }

    const { data: sess } = await (supabase as any).from('academic_sessions').select('expected_periods, campus_id').eq('id', sessionId).maybeSingle()
    if (sess?.expected_periods != null) {
      const { count } = await supabase.from('terms').select('id', { count: 'exact', head: true }).eq('session_id', sessionId).or('status.is.null,status.neq.archived')
      if ((count ?? 0) >= sess.expected_periods) {
        redirect('/settings/academic?err=' + enc(`This session is set to ${sess.expected_periods} period(s). Increase that number first.`))
        return
      }
    }

    const { error } = await supabase.from('terms').insert({
      organization_id: orgId,
      instructor_id: orgId ? null : user.id,
      session_id: sessionId,
      name,
      start_date: startDate,
      end_date: endDate,
      is_active: true,
    })

    if (error) {
      console.error('Error creating term:', error)
      redirect('/settings/academic?err=' + encodeURIComponent('Could not create the term: ' + error.message))
      return
    }

    console.log('Term created successfully')
    if (orgId) {
      try {
        const { data: orgRow } = await supabase.from('organizations').select('current_term_id').eq('id', orgId).single()
        if (!orgRow?.current_term_id) {
          const { data: made } = await supabase.from('terms').select('id').eq('organization_id', orgId).eq('session_id', sessionId).eq('name', name).order('created_at', { ascending: false }).limit(1).maybeSingle()
          if (made?.id) await supabase.rpc('set_current_term', { p_term_id: made.id })
        }
      } catch (e) { console.error('Auto-set current term failed:', e) }
    }
    revalidatePath('/settings/academic')
  } catch (error: any) {
    if (isRedirectError(error)) throw error
    console.error('Create term error:', error)
  }
}

export async function deleteSession(formData: FormData): Promise<void> {
  try {
    const { user } = await getContext()
    const supabase = await createClient()
    const id = formData.get('id') as string
    if (!id) {
      redirect('/settings/academic?err=' + encodeURIComponent('Choose a session first.'))
      return
    }

    const { count: open } = await supabase.from('terms').select('id', { count: 'exact', head: true }).eq('session_id', id).or('status.is.null,status.not.in.(closed,archived)')
    if ((open ?? 0) > 0) {
      redirect('/settings/academic?err=' + enc('Close every period in this session through the lifecycle wizard before archiving the session.'))
      return
    }

    // Soft-archive every term under this session, then the session itself.
    // Nothing is deleted — this replaces the previous hard-delete cascade,
    // which destroyed every term (and everything under it) permanently.
    await supabase
      .from('terms')
      .update({ status: 'archived', is_active: false, closed_at: new Date().toISOString(), closed_by: user.id })
      .eq('session_id', id)

    const { error } = await supabase
      .from('academic_sessions')
      .update({ status: 'archived', is_active: false, closed_at: new Date().toISOString(), closed_by: user.id })
      .eq('id', id)

    if (error) {
      console.error('Error archiving session:', error)
      return
    }

    await supabase.from('audit_logs').insert({
      user_id: user.id, action: 'session_archived', table_name: 'academic_sessions', record_id: id, new_data: { status: 'archived' },
    })

    revalidatePath('/settings/academic')
  } catch (error: any) {
    if (isRedirectError(error)) throw error
    console.error('Delete session error:', error)
  }
}

export async function deleteTerm(formData: FormData): Promise<void> {
  try {
    const { user, orgId } = await getContext()
    const supabase = await createClient()
    const id = formData.get('id') as string
    if (!id) {
      console.error('Term ID is required')
      return
    }

    const gate = await archiveGate(supabase, orgId, user.id, id)
    if (!gate.ok) { redirect(gate.to); return }

    const { error } = await supabase
      .from('terms')
      .update({ status: 'archived', is_active: false, closed_at: new Date().toISOString(), closed_by: user.id })
      .eq('id', id)

    if (error) {
      console.error('Error archiving term:', error)
      return
    }

    await supabase.from('audit_logs').insert({
      user_id: user.id, action: 'term_archived', table_name: 'terms', record_id: id, new_data: { status: 'archived' },
    })

    revalidatePath('/settings/academic')
  } catch (error: any) {
    if (isRedirectError(error)) throw error
    console.error('Delete term error:', error)
  }
}

export async function closeTerm(formData: FormData): Promise<{ closed: boolean; blockers: any[]; warnings: any[] } | void> {
  const { } = await getContext()
  const supabase = await createClient()
  const termId = formData.get('term_id') as string
  const force = formData.get('force') === 'true'

  const { data, error } = await supabase.rpc('close_term', { p_term_id: termId, p_force: force })
  if (error) {
    console.error('Error closing term:', error)
    return
  }
  revalidatePath('/settings/academic')
  return data
}

export async function closeSession(formData: FormData): Promise<{ closed: boolean; blockers: any[] } | void> {
  await getContext()
  const supabase = await createClient()
  const sessionId = formData.get('session_id') as string

  const { data, error } = await supabase.rpc('close_session', { p_session_id: sessionId })
  if (error) {
    console.error('Error closing session:', error)
    return
  }
  revalidatePath('/settings/academic')
  return data
}

export async function setCurrentTerm(formData: FormData): Promise<void> {
  try {
    const { user, orgId } = await getContext()
    const supabase = await createClient()
    const termId = (formData.get('term_id') as string) || null
    const reason = String(formData.get('reason') ?? '').trim() || null

    if (orgId) {
      const { error } = await (supabase as any).rpc('set_current_term', { p_term_id: termId, p_reason: reason })
      if (error) redirect('/settings/academic?err=' + enc(error.message))
    } else {
      const { data: u } = await supabase.from('users').select('current_term_id').eq('id', user.id).single()
      const curId = u?.current_term_id as string | null
      if (curId && curId !== termId) {
        const { data: cur } = await supabase.from('terms').select('status').eq('id', curId).maybeSingle()
        if (!CLOSED.includes(String(cur?.status ?? ''))) redirect(`/archive/term/${curId}/close`)
      }
      const { error } = await supabase.from('users').update({ current_term_id: termId }).eq('id', user.id)
      if (error) redirect('/settings/academic?err=' + enc(error.message))
    }
    revalidatePath('/settings/academic')
    revalidatePath('/reports/generate')
  } catch (error: any) {
    if (isRedirectError(error)) throw error
    console.error('Set current term error:', error)
  }
}

export async function setExpectedPeriods(formData: FormData): Promise<void> {
  try {
    await getContext()
    const supabase = await createClient()
    const { error } = await (supabase as any).rpc('set_session_expected_periods', {
      p_session_id: String(formData.get('session_id') ?? ''),
      p_expected: Number(formData.get('expected_periods')),
    })
    if (error) redirect('/settings/academic?err=' + enc(error.message))
    revalidatePath('/settings/academic')
  } catch (e) {
    if (isRedirectError(e)) throw e
    console.error('Set expected periods error:', e)
  }
}
