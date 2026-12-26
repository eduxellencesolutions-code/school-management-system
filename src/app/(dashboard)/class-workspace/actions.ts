'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

const keyOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const back = (g: string, t: string, extra = '') => `/class-workspace?class=${encodeURIComponent(g)}&term=${encodeURIComponent(t)}${extra}`

async function ctx() {
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  return { supabase, user }
}

export async function addSubject(formData: FormData) {
  const { supabase } = await ctx()
  const groupId = String(formData.get('group_id') ?? '')
  const termId = String(formData.get('term_id') ?? '')
  const kind = String(formData.get('kind') ?? 'import')
  if (!groupId || !termId) redirect('/class-workspace')

  let name = String(formData.get('name') ?? '').trim()
  let code = String(formData.get('code') ?? '').trim()
  let ownId: string | null = null

  if (kind === 'own') {
    ownId = String(formData.get('own_subject_id') ?? '')
    const { data: s } = await supabase.from('subjects').select('id, name, code').eq('id', ownId).eq('group_id', groupId).maybeSingle()
    if (!s) redirect(back(groupId, termId, '&error=subject_not_found'))
    name = s.name
    code = s.code ?? ''
  }
  if (!name) redirect(back(groupId, termId, '&error=name_required'))

  const { count } = await supabase.from('ct_subjects').select('id', { count: 'exact', head: true }).eq('group_id', groupId).eq('term_id', termId)
  const { error } = await supabase.from('ct_subjects').insert({
    group_id: groupId, term_id: termId, subject_key: keyOf(code || name), name, code: code || null,
    source: kind === 'own' ? 'own' : 'import', own_subject_id: ownId, sequence: (count ?? 0) + 1,
  })
  if (error) {
    console.error('addSubject failed:', error.code, error.message, error.details)
    redirect(back(groupId, termId, error.code === '23505' ? '&error=already_added' : '&error=save_failed'))
  }
  revalidatePath('/class-workspace')
  redirect(back(groupId, termId))
}

export async function removeSubject(formData: FormData) {
  const { supabase } = await ctx()
  const id = String(formData.get('id') ?? '')
  const groupId = String(formData.get('group_id') ?? '')
  const termId = String(formData.get('term_id') ?? '')
  await supabase.from('ct_subjects').delete().eq('id', id)
  revalidatePath('/class-workspace')
  redirect(back(groupId, termId))
}

export async function importSubjectFile(input: {
  groupId: string; termId: string; meta: Record<string, unknown>; rows: Record<string, unknown>[]
  fileName: string; hash: string; replace: boolean; force: boolean
}) {
  const { supabase } = await ctx()
  const { data, error } = await supabase.rpc('ct_save_import', {
    p_group: input.groupId, p_term: input.termId, p_meta: input.meta, p_rows: input.rows,
    p_file_name: input.fileName, p_hash: input.hash, p_replace: input.replace, p_force: input.force,
  })
  if (error) return { ok: false, error: 'rpc_failed', message: error.message } as Record<string, any>
  revalidatePath('/class-workspace')
  return (data ?? { ok: false, error: 'no_response' }) as Record<string, any>
}
export async function setEligibility(formData: FormData) {
  const { supabase } = await ctx()
  const groupId = String(formData.get('group_id') ?? '')
  const termId = String(formData.get('term_id') ?? '')
  const subjectId = String(formData.get('ct_subject_id') ?? '')
  const learnerId = String(formData.get('learner_id') ?? '')
  const status = String(formData.get('status') ?? '')
  const note = String(formData.get('note') ?? '').trim()
  const to = `/class-workspace/broadsheet?class=${encodeURIComponent(groupId)}&term=${encodeURIComponent(termId)}`
  if (!subjectId || !learnerId) redirect(to)

  if (status === 'clear') {
    await supabase.from('ct_eligibility').delete().eq('ct_subject_id', subjectId).eq('learner_id', learnerId)
    await supabase.from('ct_audit').insert({ group_id: groupId, term_id: termId, action: 'eligibility_cleared', detail: { ct_subject_id: subjectId, learner_id: learnerId } })
  } else if (['absent', 'exempt', 'withdrawn', 'new'].includes(status)) {
    await supabase.from('ct_eligibility').upsert(
      { ct_subject_id: subjectId, learner_id: learnerId, status, note: note || null, set_at: new Date().toISOString() },
      { onConflict: 'ct_subject_id,learner_id' },
    )
    await supabase.from('ct_audit').insert({ group_id: groupId, term_id: termId, action: 'eligibility_set', detail: { ct_subject_id: subjectId, learner_id: learnerId, status, note: note || null } })
  }
  revalidatePath('/class-workspace/broadsheet')
  redirect(to)
}
export async function getTemplateData(groupId: string, termId: string, ctSubjectId: string) {
  const { supabase, user } = await ctx()
  const { data: group } = await supabase.from('groups').select('id, name').eq('id', groupId).eq('instructor_id', user.id).maybeSingle()
  if (!group) return { ok: false as const, error: 'This class does not belong to your account.' }
  const { data: term } = await supabase.from('terms').select('name, session_id').eq('id', termId).maybeSingle()
  const { data: sub } = await supabase.from('ct_subjects').select('name, code').eq('id', ctSubjectId).eq('group_id', groupId).maybeSingle()
  if (!term || !sub) return { ok: false as const, error: 'Subject or term not found.' }
  let sessionName = ''
  const { data: session } = await supabase.from('academic_sessions').select('name').eq('id', term.session_id).maybeSingle()
  if (session) sessionName = session.name

  const { data: withTemplate } = await supabase.from('subjects').select('template_id').eq('group_id', groupId).not('template_id', 'is', null).limit(1)
  const templateId = withTemplate?.[0]?.template_id
  if (!templateId) return { ok: false as const, error: 'Set up the assessment columns first: open Settings, Subjects and choose a template.' }
  const { data: comps } = await supabase.from('assessment_components').select('name, max_score').eq('template_id', templateId).order('sequence')
  if (!comps || comps.length === 0) return { ok: false as const, error: 'This class has no assessment columns yet.' }

  const { data: learners } = await supabase.from('learners').select('admission_number, first_name, last_name, other_names').eq('group_id', groupId).eq('is_active', true).order('last_name')
  return {
    ok: true as const,
    meta: {
      class: group.name, session: sessionName, term: term.name, subject_name: sub.name as string, subject_code: (sub.code ?? '') as string,
      components: comps.map(c => ({ name: c.name as string, max: Number(c.max_score) })),
    },
    rows: (learners ?? []).map(l => ({ admission_no: (l.admission_number ?? '') as string, name: [l.last_name, l.first_name, l.other_names].filter(Boolean).join(' ') })),
  }
}
export async function saveManualScores(input: {
  ctSubjectId: string
  components: { name: string; max: number }[]
  rows: { learner_id: string; components: Record<string, number | null> }[]
}) {
  const { supabase } = await ctx()
  const { data, error } = await supabase.rpc('ct_save_manual', {
    p_ct_subject: input.ctSubjectId, p_components: input.components, p_rows: input.rows,
  })
  if (error) {
    console.error('saveManualScores failed:', error.code, error.message)
    return { ok: false, error: 'rpc_failed', message: error.message } as Record<string, any>
  }
  return (data ?? { ok: false, error: 'no_response' }) as Record<string, any>
}