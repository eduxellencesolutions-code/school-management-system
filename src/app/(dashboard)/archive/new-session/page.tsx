import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { startNewSessionAction } from '../actions'
import { getTranslations as getTx } from 'next-intl/server'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

const buildERRORS = (tx: (key: any) => string): Record<string, string> => ({
  terms: tx('giveTheSessionAName'),
  target: tx('chooseWhereEachClassMoves'),
  plan: tx('startingAnotherAcademicSessionNeeds2'),
  failed: tx('theNewSessionCouldNot'),
})

export default async function NewSessionPage({ searchParams }: { searchParams: Promise<SP> }) {
  const tx = await getTx('auto.dashboardArchiveNewSessionPage')
  const ERRORS = buildERRORS(tx)
  const sp = await searchParams
  const one = (k: string): string => {
    const v = sp[k]
    return (Array.isArray(v) ? v[0] : v) ?? ''
  }
  const { supabase } = await requireSolo()
  const { data: ctx } = await archiveRpc(supabase, 'solo_new_session_context', { p_from_session: one('from') || null })
  const from = ctx?.from
  const classes: any[] = from?.classes ?? []
  const terms: any[] = from?.terms ?? []
  const termRows = Math.max(terms.length, 1) + 2
  const learnerIds: string[] = classes.flatMap((c: any) => (c.students ?? []).map((s: any) => String(s.id)))

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {tx('academicRecordsArchive')}</Link>
      <div>
        <h1 className="page-title">{tx('startANewAcademicSession')}</h1>
        <p className="page-subtitle">{tx('previousClassesTermsAndResults')}</p>
      </div>

      {one('error') && ERRORS[one('error')] && <p className="text-sm text-red-600">{ERRORS[one('error')]}</p>}

      {!from ? (
        <p className="text-sm text-ink-faint">{tx('thereIsNoClosedSession')}</p>
      ) : !ctx?.can_start ? (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {tx('startingAnotherAcademicSessionNeeds')}
          <Link href="/settings/billing/solo" className="ml-2 underline">{tx('viewPlans')}</Link>
        </div>
      ) : (
        <form action={startNewSessionAction} className="flex flex-col gap-5">
          <input type="hidden" name="from" value={from.id} />
          <input type="hidden" name="term_count" value={termRows} />
          <input type="hidden" name="learner_ids" value={learnerIds.join(',')} />

          <div className="card p-5 flex flex-col gap-3">
            <h2 className="font-semibold text-sm text-ink">{tx('t1NewSessionAfter')} {from.name})</h2>
            <input name="name" required defaultValue={ctx?.suggested_name ?? ''} placeholder="e.g. 2026/2027" className="input max-w-xs" />
            <p className="text-xs text-ink-faint">{tx('yourTermsFollowThePrevious')}</p>
            {Array.from({ length: termRows }).map((_, i) => (
              <div key={i} className="grid gap-2 md:grid-cols-3">
                <input name={`term_name_${i}`} defaultValue={terms[i]?.name ?? ''} placeholder={tx('termName')} className="input input-sm" />
                <input name={`term_start_${i}`} type="date" className="input input-sm" />
                <input name={`term_end_${i}`} type="date" className="input input-sm" />
              </div>
            ))}
            <p className="text-xs text-ink-faint">{tx('columnsTermNameStartDate')}</p>
          </div>

          <div className="card p-5 flex flex-col gap-4">
            <h2 className="font-semibold text-sm text-ink">{tx('t2StudentProgression')}</h2>
            {classes.map((c: any) => (
              <div key={c.id} className="border border-surface-200 rounded p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-sm text-ink">{c.name}</p>
                  <span className="text-xs text-ink-muted">{tx('promotedStudentsMoveTo')}</span>
                  <select name={`target_${c.id}`} defaultValue="" className="input input-sm max-w-[200px]">
                    <option value="">{tx('chooseAClass')}</option>
                    {classes.filter((o: any) => o.id !== c.id).map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    <option value="new">{tx('aNewClass')}</option>
                  </select>
                  <input name={`newname_${c.id}`} placeholder={tx('newClassName')} className="input input-sm max-w-[200px]" />
                </div>
                <ul className="flex flex-col gap-1">
                  {(c.students ?? []).map((s: any) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>{s.name}{s.admission_number ? <span className="text-xs text-ink-faint"> {s.admission_number}</span> : null}</span>
                      <input type="hidden" name={`class_of_${s.id}`} value={c.id} />
                      <select name={`decision_${s.id}`} defaultValue="promote" className="input input-sm max-w-[160px]">
                        <option value="promote">{tx('promote')}</option>
                        <option value="repeat">{tx('repeatClass')}</option>
                        <option value="graduate">{tx('graduate')}</option>
                        <option value="leave">{tx('leftTheClass')}</option>
                        <option value="later">{tx('decideLaterStaysInClass')}</option>
                      </select>
                    </li>
                  ))}
                  {(c.students ?? []).length === 0 && <li className="text-xs text-ink-faint">{tx('noActiveStudentsInThis')}</li>}
                </ul>
              </div>
            ))}
            {classes.length === 0 && <p className="text-sm text-ink-faint">{tx('youHaveNoClassesYet')}</p>}
            <p className="text-xs text-ink-faint">
              {tx('newSubjectsAndClassChanges')} <Link href="/classes" className="underline">{tx('classes')}</Link>{tx('studentsWhoLeaveAreKept')}
            </p>
          </div>

          <div className="flex items-center justify-end gap-3">
            <Link href="/archive" className="text-sm text-ink-muted hover:underline">{tx('cancel')}</Link>
            <button type="submit" className="btn-primary btn-sm btn">{tx('startNewSession')}</button>
          </div>
        </form>
      )}
    </div>
  )
}
