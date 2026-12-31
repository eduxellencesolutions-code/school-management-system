import { requirePersonal, pickParam } from '@/lib/personal/ctx'
import { Flash, Section, Pill } from '@/components/personal/ui'
import { STATUS_LABELS, statusTone, fmtDate } from '@/lib/personal/research'
import { seedMilestonesAction, saveMilestoneAction, deleteMilestoneAction, extendMilestoneAction, deleteResearchFileAction } from '../../research-actions'
import Link from 'next/link'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

export default async function MilestonesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tx = await getTx('auto.myAcademicsResearchMilestonesPage')
  const sp = await searchParams
  const { c } = await requirePersonal('student')
  const { data } = await c.rpc('personal_pg_dashboard')
  const d = (data ?? {}) as Record<string, any>
  const { data: ext } = await c.from('personal_pg_extensions').select('milestone_id, previous_target, new_target, reason, approved_by, created_at').order('created_at')
  const B = '/my-academics/research/milestones'
  if (!d.has_profile) {
    return <div className="max-w-3xl flex flex-col gap-3"><h1 className="page-title">{tx('milestones')}</h1><p className="text-sm text-ink-muted">{tx('setUpYourProgrammeFirst')} <Link href="/my-academics/research" className="text-brand-600 hover:underline">{tx('researchPage')}</Link>.</p></div>
  }
  const ms = (d.milestones ?? []) as any[]
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div><h1 className="page-title">{tx('researchMilestones')}</h1><p className="page-subtitle">{tx('editTheseToMatchYour')}</p></div>
      <Flash ok={pickParam(sp, 'ok')} err={pickParam(sp, 'err')} />
      {ms.length === 0 && (
        <Section title={tx('startWithATemplate')} hint="Pick the stages that fit your programme. You can add, edit and remove any of them afterwards.">
          <form action={seedMilestonesAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="back" value={B} />
            <select name="set" defaultValue="" className="input input-sm"><option value="">{tx('suggestedForMyQualification')}</option><option value="full">{tx('fullResearch21StagesPhd')}</option><option value="masters">{tx('masterSThesis17Stages')}</option><option value="pgd">{tx('diplomaProject10Stages')}</option></select>
            <button type="submit" className="btn-primary btn-sm btn">{tx('addMilestones')}</button>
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
                {m.is_key && <Pill tone="blue">{tx('key')}</Pill>}<Pill tone={statusTone(m.status)}>{STATUS_LABELS[m.status]}</Pill>
                {m.overdue && <Pill tone="red">{tx('overdue')}</Pill>}
                <span className="text-xs text-ink-faint">{m.target_date ? `Target ${fmtDate(m.target_date)}` : tx('noTargetDate')}</span>
              </summary>
              <div className="mt-3 flex flex-col gap-4">
                <form action={saveMilestoneAction} className="grid gap-2 md:grid-cols-4">
                  <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={m.id} />
                  <input name="title" required defaultValue={m.title} className="input input-sm md:col-span-3" />
                  <input name="sequence" type="number" defaultValue={m.sequence} className="input input-sm" title={tx('order')} />
                  <textarea name="description" rows={2} defaultValue={m.description ?? ''} placeholder={tx('description')} className="input md:col-span-4" />
                  <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('start')}</label><input name="start" type="date" defaultValue={m.start_date ?? ''} className="input input-sm" /></div>
                  <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('target')}</label><input name="target" type="date" defaultValue={m.target_date ?? ''} className="input input-sm" /></div>
                  <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('completed')}</label><input name="completed" type="date" defaultValue={m.completed_date ?? ''} className="input input-sm" /></div>
                  <div className="flex flex-col gap-1"><label className="text-xs text-ink-faint">{tx('status')}</label>
                    <select name="status" defaultValue={m.status} className="input input-sm">{Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                  <textarea name="feedback" rows={2} defaultValue={m.feedback ?? ''} placeholder={tx('feedbackReceived')} className="input md:col-span-2" />
                  <textarea name="notes" rows={2} defaultValue={m.notes ?? ''} placeholder={tx('yourNotes')} className="input md:col-span-2" />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_key" defaultChecked={m.is_key} /> {tx('keyDeadline')}</label>
                  <div className="md:col-span-3 flex gap-3"><button type="submit" className="btn-primary btn-sm btn">{tx('saveMilestone')}</button></div>
                </form>
                <div className="border-t border-surface-100 pt-3 flex flex-col gap-2">
                  <p className="text-xs font-medium text-ink-muted">{tx('extensionRecordAnApprovedChange')}</p>
                  {exts.map((e, i) => <p key={i} className="text-xs text-ink-faint">{fmtDate(e.previous_target)} {tx('to')} {fmtDate(e.new_target)}: {e.reason}{e.approved_by ? ` (approved by ${e.approved_by})` : ''}</p>)}
                  <form action={extendMilestoneAction} className="flex flex-wrap gap-2 items-end">
                    <input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={m.id} />
                    <input name="new_target" type="date" required className="input input-sm" /><input name="reason" required placeholder={tx('reason')} className="input input-sm" /><input name="approved_by" placeholder={tx('approvedBy')} className="input input-sm" />
                    <button type="submit" className="btn-secondary btn-sm btn">{tx('recordExtension')}</button>
                  </form>
                </div>
                <div className="border-t border-surface-100 pt-3 flex flex-col gap-2">
                  <p className="text-xs font-medium text-ink-muted">{tx('filesAProposalApprovalLetter')}</p>
                  {(m.files as any[]).map(f => (
                    <div key={f.id} className="flex items-center gap-3 text-xs"><a href={`/api/my-academics/research-evidence/${f.id}`} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">{f.file_name}</a>
                      <form action={deleteResearchFileAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={f.id} /><button type="submit" className="text-red-600 hover:underline">{tx('remove')}</button></form></div>
                  ))}
                  <form action="/api/my-academics/research-evidence" method="post" encType="multipart/form-data" className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="milestone_id" value={m.id} /><input type="hidden" name="back" value={B} />
                    <input type="file" name="file" required accept="application/pdf,image/png,image/jpeg,image/webp" className="text-xs" />
                    <button type="submit" className="btn-secondary btn-sm btn">{tx('upload')}</button><span className="text-[10px] text-ink-faint">{tx('pdfPngJpegOrWebp')}</span>
                  </form>
                </div>
                <form action={deleteMilestoneAction}><input type="hidden" name="back" value={B} /><input type="hidden" name="id" value={m.id} /><button type="submit" className="text-xs text-red-600 hover:underline">{tx('removeThisMilestoneAndIts')}</button></form>
              </div>
            </details>
          )
        })}
      </div>
      <Section title={tx('addYourOwnMilestone')}>
        <form action={saveMilestoneAction} className="grid gap-2 md:grid-cols-4 items-end">
          <input type="hidden" name="back" value={B} /><input type="hidden" name="status" value="not_started" />
          <input name="title" required placeholder={tx('title')} className="input input-sm md:col-span-2" />
          <input name="target" type="date" className="input input-sm" title={tx('targetDate')} />
          <button type="submit" className="btn-secondary btn-sm btn">{tx('add')}</button>
        </form>
      </Section>
    </div>
  )
}