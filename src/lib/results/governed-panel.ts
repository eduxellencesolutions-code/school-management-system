// Server-side data for the governed report panel. Every read goes through the signed-in user's own access rules.
export async function loadGovernedPanel(supabase: any, report: any, userId: string, orgId: string | null) {
  if (!orgId || !report?.run_id) return null

  const { data: run } = await supabase
    .from('result_runs').select('id, state, version_no, group_id').eq('id', report.run_id).maybeSingle()
  if (!run) return null

  const { data: capsData } = await supabase.rpc('rw_caps', { p_org: orgId, p_user: userId, p_group: run.group_id })
  const caps: string[] = Array.isArray(capsData) ? capsData : []

  const [approvalRes, correctionRes, publicationRes, eventsRes] = await Promise.all([
    supabase.from('result_approvals').select('decision, reason').eq('run_id', run.id).is('voided_at', null)
      .order('decided_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('result_corrections').select('id, status, reason, decision_note').eq('run_id', run.id)
      .order('requested_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('result_publications').select('id, version_no, published_at, student_count').eq('run_id', run.id)
      .eq('is_current', true).maybeSingle(),
    supabase.from('result_workflow_events').select('id, event_type, from_state, to_state, actor_id, created_at').eq('run_id', run.id)
      .order('created_at', { ascending: false }).limit(12),
  ])

  const approval = approvalRes.data as any
  const correction = correctionRes.data as any
  const publication = publicationRes.data as any
  const events = (eventsRes.data ?? []) as any[]

  let batch: any = null
  if (publication?.id) {
    const { data } = await supabase
      .from('result_notification_batches')
      .select('id, kind, status, recipient_count, skipped_count, estimated_cost_ngn, gaps')
      .eq('publication_id', publication.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
    batch = data
  }

  const actorIds = Array.from(new Set(events.map((e) => e.actor_id).filter(Boolean)))
  const names = new Map<string, string>()
  if (actorIds.length) {
    const { data: people } = await supabase.from('users').select('id, name').in('id', actorIds)
    for (const u of (people ?? []) as any[]) names.set(u.id, u.name)
  }

  return {
    reportId: report.id as string,
    groupId: run.group_id as string,
    caps,
    run: { id: run.id as string, state: run.state as string, versionNo: Number(run.version_no ?? 1) },
    returnReason: run.state === 'returned' && approval?.decision === 'returned' ? (approval.reason as string) : null,
    correction: correction
      ? { id: correction.id as string, status: correction.status as string, reason: correction.reason as string, decisionNote: (correction.decision_note ?? null) as string | null }
      : null,
    publication: publication
      ? { id: publication.id as string, versionNo: Number(publication.version_no ?? 1), publishedAt: (publication.published_at ?? null) as string | null, studentCount: publication.student_count == null ? null : Number(publication.student_count) }
      : null,
    batch: batch
      ? { id: batch.id as string, kind: batch.kind as string, status: batch.status as string, recipientCount: Number(batch.recipient_count ?? 0), skippedCount: Number(batch.skipped_count ?? 0), estimatedCostNgn: batch.estimated_cost_ngn == null ? null : Number(batch.estimated_cost_ngn), gaps: batch.gaps ?? {} }
      : null,
    events: events.map((e) => ({
      id: e.id as string, type: String(e.event_type ?? ''), from: (e.from_state ?? null) as string | null, to: (e.to_state ?? null) as string | null,
      actor: e.actor_id ? names.get(e.actor_id) ?? '' : '', at: e.created_at as string,
    })),
  }
}
