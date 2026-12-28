'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'

export async function closeTermAction(formData: FormData) {
  const termId = String(formData.get('term_id') ?? '')
  const reason = String(formData.get('reason') ?? '').trim()
  if (!termId) redirect('/archive')
  const { supabase } = await requireSolo()
  if (formData.get('confirm') !== 'on') redirect(`/archive/term/${termId}/close?error=confirm`)

  const { data, error } = await archiveRpc(supabase, 'solo_close_term', { p_term_id: termId, p_reason: reason || null })
  if (error || !data) redirect(`/archive/term/${termId}/close?error=failed`)
  if (data.requires_reason) redirect(`/archive/term/${termId}/close?error=reason`)

  revalidatePath('/archive')
  revalidatePath('/settings/academic')
  redirect(`/archive/term/${termId}?closed=1`)
}

export async function closeSessionAction(formData: FormData) {
  const sessionId = String(formData.get('session_id') ?? '')
  const reason = String(formData.get('reason') ?? '').trim()
  if (!sessionId) redirect('/archive')
  const { supabase } = await requireSolo()
  if (formData.get('confirm') !== 'on') redirect(`/archive/session/${sessionId}/close?error=confirm`)

  const { data, error } = await archiveRpc(supabase, 'solo_close_session', { p_session_id: sessionId, p_reason: reason || null })
  if (error || !data) redirect(`/archive/session/${sessionId}/close?error=failed`)
  if (!data.closed) redirect(`/archive/session/${sessionId}/close?error=open_terms`)

  revalidatePath('/archive')
  revalidatePath('/settings/academic')
  redirect('/archive?session_closed=1')
}

export async function correctScoreAction(formData: FormData) {
  const termId = String(formData.get('term_id') ?? '')
  const learnerId = String(formData.get('learner_id') ?? '')
  const scoreId = String(formData.get('score_id') ?? '')
  const reason = String(formData.get('reason') ?? '').trim()
  const raw = String(formData.get('new_score') ?? '').trim()
  const back = `/archive/term/${termId}/correct?learner=${learnerId}`
  if (!termId || !learnerId || !scoreId) redirect('/archive')
  const { supabase } = await requireSolo()

  const value = Number(raw)
  if (raw === '' || !Number.isFinite(value)) redirect(`${back}&msg=${encodeURIComponent('Enter a valid score.')}`)

  const { data, error } = await archiveRpc(supabase, 'solo_correct_archived_score', { p_score_id: scoreId, p_new_score: value, p_reason: reason })
  if (error || !data) redirect(`${back}&msg=${encodeURIComponent((error?.message ?? 'The correction could not be saved.').slice(0, 200))}`)

  revalidatePath(`/archive/term/${termId}`)
  redirect(`${back}&saved=${data.changed ? '1' : '0'}`)
}

export async function startNewSessionAction(formData: FormData) {
  const from = String(formData.get('from') ?? '')
  const name = String(formData.get('name') ?? '').trim()
  const back = `/archive/new-session?from=${from}`
  if (!from) redirect('/archive')
  const { supabase } = await requireSolo()

  const termCount = Math.min(Number(formData.get('term_count') ?? 0) || 0, 12)
  const terms: { name: string; start_date: string; end_date: string }[] = []
  for (let i = 0; i < termCount; i++) {
    const tname = String(formData.get(`term_name_${i}`) ?? '').trim()
    if (!tname) continue
    terms.push({ name: tname, start_date: String(formData.get(`term_start_${i}`) ?? ''), end_date: String(formData.get(`term_end_${i}`) ?? '') })
  }
  if (!name || terms.length === 0 || terms.some(t => !t.start_date || !t.end_date || t.start_date > t.end_date)) redirect(`${back}&error=terms`)
  const ordered = [...terms].sort((a, b) => (a.start_date < b.start_date ? -1 : 1))
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i - 1].end_date >= ordered[i].start_date) redirect(`${back}&error=terms`)
  }

  const moves: Record<string, unknown>[] = []
  const learnerIds = String(formData.get('learner_ids') ?? '').split(',').filter(Boolean)
  for (const lid of learnerIds) {
    const decision = String(formData.get(`decision_${lid}`) ?? 'promote')
    const classId = String(formData.get(`class_of_${lid}`) ?? '')
    const move: Record<string, unknown> = { learner_id: lid, decision }
    if (decision === 'promote') {
      const target = String(formData.get(`target_${classId}`) ?? '')
      if (!target) redirect(`${back}&error=target`)
      if (target === 'new') {
        const newName = String(formData.get(`newname_${classId}`) ?? '').trim()
        if (!newName) redirect(`${back}&error=target`)
        move.to_class_name = newName
      } else {
        move.to_class_id = target
      }
    }
    moves.push(move)
  }

  const { data, error } = await archiveRpc(supabase, 'solo_start_new_session', { p_from_session: from, p_name: name, p_terms: terms, p_moves: moves })
  if (error || !data) {
    const msg = error?.message ?? ''
    redirect(`${back}&error=${msg.includes('Solo Teacher Pro') ? 'plan' : 'failed'}`)
  }

  revalidatePath('/archive')
  revalidatePath('/settings/academic')
  revalidatePath('/classes')
  redirect('/archive?new_session=1')
}
