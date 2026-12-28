import { aiGenerateJson } from '@/lib/ai'
import { ChatError } from '@/lib/ai-setup/conversation/engine'
import { PERSONAL, TURN_SCHEMAS, mergeDraft, personalGaps, personalPayloads, personalSystem, type PersonalFlow, type PGap } from './flows'

async function loadSession(sb: any, userId: string, sessionId: string, flow: PersonalFlow) {
  if (!sessionId) throw new ChatError('sessionId is required.', 400)
  const { data, error } = await sb.from('ai_setup_sessions').select('id, owner_user_id, flow, progress').eq('id', sessionId).maybeSingle()
  if (error || !data || data.owner_user_id !== userId || data.flow !== flow) throw new ChatError('Setup session not found.', 404)
  return data as { id: string; owner_user_id: string; progress: any }
}

function questionText(gaps: PGap[]): string {
  if (gaps.length === 0) return 'I have everything needed. Press "Create plan for review" to check it and confirm.'
  return `To continue, I need:\n${gaps.slice(0, 2).map((g) => `- ${g.question}`).join('\n')}`
}

export async function handleTurn(sb: any, userId: string, flow: PersonalFlow, input: { sessionId: string; message: string }) {
  const message = (input.message ?? '').trim()
  if (!message) throw new ChatError('Type a message first.', 400)
  if (message.length > 4000) throw new ChatError('That message is too long. Please shorten it.', 400)
  const session = await loadSession(sb, userId, input.sessionId, flow)
  const { count } = await sb.from('ai_setup_messages').select('id', { count: 'exact', head: true }).eq('session_id', session.id)
  if ((count ?? 0) >= 200) throw new ChatError('This setup conversation has reached its message limit.', 429)

  const draft = session.progress?.conversation?.draft ?? {}
  const { data: rows } = await sb.from('ai_setup_messages').select('role, content').eq('session_id', session.id).order('created_at', { ascending: false }).limit(12)
  const history = ((rows ?? []) as { role: string; content: string }[])
    .reverse()
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))
  while (history.length && history[0].role !== 'user') history.shift()

  const { data: parsed, response } = await aiGenerateJson(
    { system: personalSystem(flow, draft), messages: [...history, { role: 'user', content: message }], temperature: 0.1 },
    TURN_SCHEMAS[flow] as any,
  )
  const p = parsed as any
  const next = mergeDraft(flow, draft, p.updates ?? {})
  const gaps = personalGaps(flow, next)
  const reply = `${String(p.reply ?? '').trim()}\n\n${questionText(gaps)}`.trim()

  await sb.from('ai_setup_messages').insert({ session_id: session.id, role: 'user', content: message })
  await sb.from('ai_setup_messages').insert({ session_id: session.id, role: 'assistant', content: reply })
  await sb
    .from('ai_setup_sessions')
    .update({ progress: { ...(session.progress ?? {}), conversation: { ...(session.progress?.conversation ?? {}), draft: next, updatedAt: new Date().toISOString() } }, updated_at: new Date().toISOString() })
    .eq('id', session.id)
  return { reply, ready: gaps.length === 0, gaps, draft: next, usage: response.usage, latencyMs: response.latencyMs }
}

export async function finalizePlan(sb: any, userId: string, flow: PersonalFlow, sessionId: string) {
  const session = await loadSession(sb, userId, sessionId, flow)
  const draft = session.progress?.conversation?.draft ?? {}
  const gaps = personalGaps(flow, draft)
  if (gaps.length > 0) throw new ChatError('Some information is still missing or conflicting.', 409, gaps as any)

  const payloads = personalPayloads(flow, draft)
  const problems: string[] = []
  const items: { stage_key: string; payload: unknown }[] = []
  for (const stage of PERSONAL[flow].order) {
    if (!(stage in payloads)) continue
    const r = PERSONAL[flow].schemas[stage].safeParse(payloads[stage])
    if (!r.success) problems.push(`${stage}: ${r.error.issues.map((i: any) => `${i.path.join('.')} ${i.message}`.trim()).join('; ')}`)
    else items.push({ stage_key: stage, payload: r.data })
  }
  if (problems.length) throw new ChatError(`The plan did not pass validation. ${problems.join(' | ')}`, 422)
  if (items.length === 0) throw new ChatError('There is nothing to apply. Every step was skipped.', 409)

  const { data: last } = await sb.from('ai_setup_plans').select('version').eq('session_id', session.id).order('version', { ascending: false }).limit(1)
  const version = ((last?.[0]?.version as number | undefined) ?? 0) + 1
  const { data: plan, error: planErr } = await sb.from('ai_setup_plans').insert({ session_id: session.id, version, status: 'proposed' }).select('id').single()
  if (planErr || !plan) throw new ChatError('Could not create the plan.', 500)
  const { error: itemErr } = await sb
    .from('ai_setup_plan_items')
    .insert(items.map((i) => ({ plan_id: plan.id, stage_key: i.stage_key, item_key: 'main', source: 'suggested', payload: i.payload, status: 'pending' })))
  if (itemErr) {
    await sb.from('ai_setup_plans').delete().eq('id', plan.id)
    throw new ChatError('Could not save the plan sections.', 500)
  }
  await sb
    .from('ai_setup_sessions')
    .update({ status: 'plan_ready', progress: { ...(session.progress ?? {}), conversation: { ...(session.progress?.conversation ?? {}), planId: plan.id } }, updated_at: new Date().toISOString() })
    .eq('id', session.id)
  return { planId: plan.id as string, version, items }
}