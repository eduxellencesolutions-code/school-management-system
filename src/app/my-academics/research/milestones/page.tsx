import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { STATUS_LABELS, statusTone, fmtDate } from '@/lib/personal/research'
import { seedMilestonesAction, saveMilestoneAction, deleteMilestoneAction, extendMilestoneAction, deleteResearchFileAction } from '../../research-actions'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function MilestonesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.rpc('personal_pg_dashboard')
  const d = (data ?? {}) as Record<string, any>
  const { data: ext } = await c.from('personal_pg_extensions').select('milestone_id, previous_target, new_target, reason, approved_by, created_at').order('created_at')
  const B = '/my-academics/research/milestones'
  if (!d.has_profile) {
    return <div className="max-w-3xl flex flex-col gap-3"><h1 className="page-title">Milestones</h1><p className="text-sm text-ink-muted">Set up your programme first on the <Link href="/my-academics/research" className="text-brand-600 hover:underline">research page</Link>.</p></div>
  }
  const ms = (d.milestones ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">Research milestones</h1><p className="page-subtitle">Edit these to match your institution. Mark a milestone approved or completed only when your institution has actually approved it.</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {ms.length === 0 && (
        <Section title="Start with a template" hint="Pick the stages that fit your programme. You can add, edit and remove any of them afterwards.">
          <form action={seedMilestonesAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="back" value={B} />
            <select name="set" defaultValue="" className="input input-sm"><option value="">Suggested for my qualification</option><option value="full">Full research (21 stages, PhD or MPhil)</option><option value="masters">Master&apos;s thesis (17 stages)</option><option value="pgd">Diploma project (10 stages)</option></select>
            <button type="submit" className="btn-primary btn-sm btn">Add milestones</button>
          </form>
        </Section>
      )}
      <div className="flex flex-col gap-2">
        {ms.map(m => {
          const exts = ((ext ?? []) as any[]).filter(e => e.milestone_id === m.id)
          return (
            <details key={m.id} className="card p-4">
              <summary className="cursor-pointer flex flex-wrap items-center gap-2 text-sm">
                <span className="text-ink-faint w-6">{m.sequence}.</span><span className="font-medium text-ink">{m.title}</span>
                {m.is_key && <Pill tone="blue">Key</Pill>}<Pill tone={statusTone(m.status)}>{STATUS_LABELS[m.status]}</Pill>
                {m.overdue && <Pill tone="red">Overdue</Pill>}
                <span className="text-xs text-ink-faint">{m.target_date ? `Target ${fmtDate(m.target_date)}` : 'No target date'}</span>
              </summary>
              <div className="mt-3 flex flex-col gap-4">
                <form action={saveMilestoneAction} className="grid gap-2 md:grid-cols-4">
                  <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={m.id} />
                  <input name="title" required defaultValue={m.title} className="input input-sm md:col-span-3" />
                  <input name="sequence" type="number" defaultValue={m.sequence} className="input input-sm" title="Order" />
                  <textarea name="description" rows={2} defaultValue={m.description ?? ''} placeholder="Description" className="input md:col-span-4" />
                  <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Start</label><input name="start" type="date" defaultValue={m.start_date ?? ''} className="input input-sm" /></div>
                  <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Target</label><input name="target" type="date" defaultValue={m.target_date ?? ''} className="input input-sm" /></div>
                  <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Completed</label><input name="completed" type="date" defaultValue={m.completed_date ?? ''} className="input input-sm" /></div>
                  <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">Status</label>
                    <select name="status" defaultValue={m.status} className="input input-sm">{Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                  <textarea name="feedback" rows={2} defaultValue={m.feedback ?? ''} placeholder="Feedback received" className="input md:col-span-2" />
                  <textarea name="notes" rows={2} defaultValue={m.notes ?? ''} placeholder="Your notes" className="input md:col-span-2" />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_key" defaultChecked={m.is_key} /> Key deadline</label>
                  <div className="md:col-span-3 flex gap-3"><button type="submit" className="btn-primary btn-sm btn">Save milestone</button></div>
                </form>
                <div className="border-t border-surface-100 pt-3 flex flex-col gap-2">
                  <p className="text-xs font-medium text-ink-muted">Extension (record an approved change of date)</p>
                  {exts.map((e, i) => <p key={i} className="text-xs text-ink-faint">{fmtDate(e.previous_target)} to {fmtDate(e.new_target)}: {e.reason}{e.approved_by ? ` (approved by ${e.approved_by})` : ''}</p>)}
                  <form action={extendMilestoneAction} className="flex flex-wrap gap-2 items-end">
                    <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={m.id} />
                    <input name="new_target" type="date" required className="input input-sm" /><input name="reason" required placeholder="Reason" className="input input-sm" /><input name="approved_by" placeholder="Approved by" className="input input-sm" />
                    <button type="submit" className="btn-secondary btn-sm btn">Record extension</button>
                  </form>
                </div>
                <div className="border-t border-surface-100 pt-3 flex flex-col gap-2">
                  <p className="text-xs font-medium text-ink-muted">Files (a proposal, approval letter, feedback). Private to you.</p>
                  {(m.files as any[]).map(f => (
                    <div key={f.id} className="flex items-center gap-3 text-xs"><a href={`/api/my-academics/research-evidence/${f.id}`} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">{f.file_name}</a>
                      <form action={deleteResearchFileAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={f.id} /><button type="submit" className="text-red-600 hover:underline">Remove</button></form></div>
                  ))}
                  <form action="/api/my-academics/research-evidence" method="post" encType="multipart/form-data" className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="milestone_id" value={m.id} /><input type="hidden" name="back" value={B} />
                    <input type="file" name="file" required accept="application/pdf,image/png,image/jpeg,image/webp" className="text-xs" />
                    <button type="submit" className="btn-secondary btn-sm btn">Upload</button><span className="text-[10px] text-ink-faint">PDF, PNG, JPEG or WebP, up to 10 MB.</span>
                  </form>
                </div>
                <form action={deleteMilestoneAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={m.id} /><button type="submit" className="text-xs text-red-600 hover:underline">Remove this milestone and its files</button></form>
              </div>
            </details>
          )
        })}
      </div>
      <Section title="Add your own milestone">
        <form action={saveMilestoneAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="status" value="not_started" />
          <input name="title" required placeholder="Title" className="input input-sm md:col-span-2" />
          <input name="target" type="date" className="input input-sm" title="Target date" />
          <button type="submit" className="btn-secondary btn-sm btn">Add</button>
        </form>
      </Section>
    </div>
  )
}