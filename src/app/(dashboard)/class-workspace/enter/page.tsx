import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import ScoreGrid from './ScoreGrid'

export const dynamic = 'force-dynamic'

export default async function EnterScoresPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const groupId = sp.class ?? ''
  const termId = sp.term ?? ''
  const subjectId = sp.subject ?? ''
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  if (!groupId || !termId || !subjectId) redirect('/class-workspace')
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (profile?.organization_id) redirect('/dashboard')

  const [{ data: group }, { data: sub }] = await Promise.all([
    supabase.from('groups').select('id, name').eq('id', groupId).eq('instructor_id', user.id).maybeSingle(),
    supabase.from('ct_subjects').select('id, name, code, source, components').eq('id', subjectId).eq('group_id', groupId).maybeSingle(),
  ])
  if (!group || !sub) redirect('/class-workspace')
  const backHref = `/class-workspace?class=${groupId}&term=${termId}`

  let comps: { name: string; max: number }[] = Array.isArray(sub.components)
    ? (sub.components as any[]).map(c => ({ name: String(c.name), max: Number(c.max) })) : []
  if (comps.length === 0) {
    const { data: withT } = await supabase.from('subjects').select('template_id').eq('group_id', groupId).not('template_id', 'is', null).limit(1)
    const tid = withT?.[0]?.template_id
    if (tid) {
      const { data: ac } = await supabase.from('assessment_components').select('name, max_score').eq('template_id', tid).order('sequence')
      comps = (ac ?? []).map((c: any) => ({ name: String(c.name), max: Number(c.max_score) }))
    }
  }

  if (sub.source === 'own' || comps.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Link href={backHref} className="text-sm text-ink-muted hover:text-brand-500">{'\u2190'} Back to the workspace</Link>
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {sub.source === 'own'
            ? 'This is one of your own subjects. Enter its scores in Score Entry; they are read automatically.'
            : 'Set up the assessment columns first: open Settings, Subjects and choose a template.'}
        </p>
      </div>
    )
  }

  const { data: learners } = await supabase.from('learners')
    .select('id, admission_number, first_name, last_name, other_names')
    .eq('group_id', groupId).eq('is_active', true).order('last_name')

  const { data: imps } = await supabase.from('ct_imports').select('id, status').eq('ct_subject_id', sub.id)
    .in('status', ['active', 'draft']).order('uploaded_at', { ascending: false })
  const imp = (imps ?? []).find((x: any) => x.status === 'active') ?? (imps ?? [])[0]
  const initial: Record<string, Record<string, number>> = {}
  if (imp) {
    const { data: sc } = await supabase.from('ct_scores').select('learner_id, components').eq('import_id', imp.id)
    for (const r of sc ?? []) {
      if (!r.learner_id) continue
      const o: Record<string, number> = {}
      const c = (r.components ?? {}) as Record<string, unknown>
      for (const k of Object.keys(c)) { const v = c[k]; if (v !== null && v !== '' && Number.isFinite(Number(v))) o[k] = Number(v) }
      initial[r.learner_id as string] = o
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href={backHref} className="text-sm text-ink-muted hover:text-brand-500">{'\u2190'} Back to the workspace</Link>
        <h1 className="page-title mt-1">{sub.name}{sub.code ? ` (${sub.code})` : ''} - {group.name}</h1>
        <p className="text-xs text-ink-muted">Type the scores from your paper sheet. Everything saves by itself; totals, grades and positions update as you type.</p>
      </div>
      <ScoreGrid
        ctSubjectId={sub.id}
        defs={comps}
        learners={(learners ?? []).map((l: any) => ({ id: l.id as string, admission: (l.admission_number ?? '') as string, name: [l.last_name, l.first_name, l.other_names].filter(Boolean).join(' ') }))}
        initial={initial}
        backHref={backHref}
      />
    </div>
  )
}