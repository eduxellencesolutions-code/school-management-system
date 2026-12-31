import { Fragment } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getTranslations as getTx } from 'next-intl/server'

type Comp = { id: string; template_id: string; name: string; max_score: number; sequence: number }

export default async function DashboardScoreGrid({ groupId, termId, title, enterLabel, studentLabel }: {
  groupId: string; termId?: string | null; title: string; enterLabel: string; studentLabel: string
}) {
  const tx = await getTx('auto.componentsDashboardDashboardScoreGrid')
  const supabase = await createClient()
  const [{ data: learners }, { data: subjects }] = await Promise.all([
    supabase.from('learners').select('id, first_name, last_name, admission_number').eq('group_id', groupId).eq('is_active', true).order('last_name'),
    supabase.from('subjects').select('id, name, template_id').eq('group_id', groupId).eq('is_active', true).order('name'),
  ])
  if (!learners?.length || !subjects?.length) return null

  const templateIds = Array.from(new Set(subjects.map(s => s.template_id).filter(Boolean))) as string[]
  const compsRes: { data: Comp[] | null } = templateIds.length
    ? await supabase.from('assessment_components').select('id, template_id, name, max_score, sequence').in('template_id', templateIds).order('sequence')
    : { data: [] }
  const comps = compsRes.data ?? []
  const compsOf = (templateId: string | null) => comps.filter(c => c.template_id === templateId)

  let q = supabase.from('scores').select('learner_id, subject_id, component_id, score')
    .in('learner_id', learners.map(l => l.id)).in('subject_id', subjects.map(s => s.id))
  if (termId) q = q.eq('term_id', termId)
  const { data: scores } = await q
  const byCell = new Map<string, number>()
  for (const s of scores ?? []) if (s.score !== null) byCell.set(`${s.learner_id}|${s.subject_id}|${s.component_id}`, Number(s.score))

  const th = 'px-2 py-2 text-center text-xs font-semibold text-ink-muted'
  return (
    <div className="card">
      <div className="card-header flex items-center justify-between">
        <h2 className="font-semibold text-sm text-ink">{title}</h2>
        <Link href={`/scores?class=${groupId}`} className="text-xs text-brand-500 hover:underline">{enterLabel}</Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-200">
              <th rowSpan={2} className="text-left px-3 py-2 text-xs font-semibold text-ink-muted uppercase tracking-wider sticky left-0 bg-white z-10">{studentLabel}</th>
              {subjects.map(s => <th key={s.id} colSpan={compsOf(s.template_id).length + 1} className={`${th} uppercase tracking-wider border-l border-surface-200`}>{s.name}</th>)}
            </tr>
            <tr className="border-b border-surface-200">
              {subjects.map(s => (
                <Fragment key={s.id}>
                  {compsOf(s.template_id).map((c, i) => <th key={c.id} className={`${th} font-normal ${i === 0 ? 'border-l border-surface-200' : ''}`}>{c.name} <span className="text-ink-faint">/{Number(c.max_score)}</span></th>)}
                  <th key={`${s.id}-t`} className={`${th} ${compsOf(s.template_id).length === 0 ? 'border-l border-surface-200' : ''}`}>{tx('total')}</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {learners.map(l => (
              <tr key={l.id} className="border-b border-surface-100 hover:bg-surface-50 transition-colors">
                <td className="px-3 py-2 font-medium text-ink sticky left-0 bg-white whitespace-nowrap text-xs">
                  {`${l.last_name} ${l.first_name}`}<span className="text-[10px] text-ink-faint ml-2 font-mono">{l.admission_number}</span>
                </td>
                {subjects.map(s => {
                  const cs = compsOf(s.template_id)
                  const vals = cs.map(c => byCell.get(`${l.id}|${s.id}|${c.id}`))
                  const any = vals.some(v => v !== undefined)
                  const total = vals.reduce<number>((a, v) => a + (v ?? 0), 0)
                  return (
                    <>
                      {cs.map((c, i) => <td key={c.id} className={`px-2 py-2 text-center font-mono text-xs ${i === 0 ? 'border-l border-surface-100' : ''}`}>{byCell.has(`${l.id}|${s.id}|${c.id}`) ? byCell.get(`${l.id}|${s.id}|${c.id}`) : <span className="text-ink-faint">{'\u2014'}</span>}</td>)}
                      <td key={`${s.id}-t`} className="px-2 py-2 text-center font-mono text-sm font-semibold text-ink">{any ? total : <span className="text-ink-faint font-normal">{'\u2014'}</span>}</td>
                    </>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}