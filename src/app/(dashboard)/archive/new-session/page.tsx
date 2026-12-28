import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { startNewSessionAction } from '../actions'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

const ERRORS: Record<string, string> = {
  terms: 'Give the session a name. Every term you keep needs a name, a start date and an end date, and terms cannot overlap.',
  target: 'Choose where each class moves to, or mark its students as repeating, leaving or graduating.',
  plan: 'Starting another academic session needs Solo Teacher Pro. All your records stay available.',
  failed: 'The new session could not be started. Please try again.',
}

export default async function NewSessionPage({ searchParams }: { searchParams: Promise<SP> }) {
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
      <Link href="/archive" className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> Academic Records Archive</Link>
      <div>
        <h1 className="page-title">Start a new academic session</h1>
        <p className="page-subtitle">Previous classes, terms and results stay exactly as they were. Only the new session starts fresh.</p>
      </div>

      {one('error') && ERRORS[one('error')] && <p className="text-sm text-red-600">{ERRORS[one('error')]}</p>}

      {!from ? (
        <p className="text-sm text-ink-faint">There is no closed session waiting for a successor. Close your current session first from the archive.</p>
      ) : !ctx?.can_start ? (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Starting another academic session needs Solo Teacher Pro. Your records stay available.
          <Link href="/settings/billing/solo" className="ml-2 underline">View plans</Link>
        </div>
      ) : (
        <form action={startNewSessionAction} className="flex flex-col gap-5">
          <input type="hidden" name="from" value={from.id} />
          <input type="hidden" name="term_count" value={termRows} />
          <input type="hidden" name="learner_ids" value={learnerIds.join(',')} />

          <div className="card p-5 flex flex-col gap-3">
            <h2 className="font-semibold text-sm text-ink">1. New session (after {from.name})</h2>
            <input name="name" required defaultValue={ctx?.suggested_name ?? ''} placeholder="e.g. 2026/2027" className="input max-w-xs" />
            <p className="text-xs text-ink-faint">Your terms follow the previous session. Rename, add or leave rows blank to skip a term.</p>
            {Array.from({ length: termRows }).map((_, i) => (
              <div key={i} className="grid gap-2 md:grid-cols-3">
                <input name={`term_name_${i}`} defaultValue={terms[i]?.name ?? ''} placeholder="Term name" className="input input-sm" />
                <input name={`term_start_${i}`} type="date" className="input input-sm" />
                <input name={`term_end_${i}`} type="date" className="input input-sm" />
              </div>
            ))}
            <p className="text-xs text-ink-faint">Columns: term name, start date, end date (both dates are required for each term you keep).</p>
          </div>

          <div className="card p-5 flex flex-col gap-4">
            <h2 className="font-semibold text-sm text-ink">2. Student progression</h2>
            {classes.map((c: any) => (
              <div key={c.id} className="border border-surface-200 rounded p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-sm text-ink">{c.name}</p>
                  <span className="text-xs text-ink-muted">promoted students move to</span>
                  <select name={`target_${c.id}`} defaultValue="" className="input input-sm max-w-[200px]">
                    <option value="">Choose a class</option>
                    {classes.filter((o: any) => o.id !== c.id).map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    <option value="new">A new class...</option>
                  </select>
                  <input name={`newname_${c.id}`} placeholder="New class name" className="input input-sm max-w-[200px]" />
                </div>
                <ul className="flex flex-col gap-1">
                  {(c.students ?? []).map((s: any) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                      <span>{s.name}{s.admission_number ? <span className="text-xs text-ink-faint"> {s.admission_number}</span> : null}</span>
                      <input type="hidden" name={`class_of_${s.id}`} value={c.id} />
                      <select name={`decision_${s.id}`} defaultValue="promote" className="input input-sm max-w-[160px]">
                        <option value="promote">Promote</option>
                        <option value="repeat">Repeat class</option>
                        <option value="graduate">Graduate</option>
                        <option value="leave">Left the class</option>
                        <option value="later">Decide later (stays in class for now)</option>
                      </select>
                    </li>
                  ))}
                  {(c.students ?? []).length === 0 && <li className="text-xs text-ink-faint">No active students in this class.</li>}
                </ul>
              </div>
            ))}
            {classes.length === 0 && <p className="text-sm text-ink-faint">You have no classes yet.</p>}
            <p className="text-xs text-ink-faint">
              New subjects and class changes can be made afterwards in <Link href="/classes" className="underline">Classes</Link>. Students who leave are kept in the archive and are never deleted.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3">
            <Link href="/archive" className="text-sm text-ink-muted hover:underline">Cancel</Link>
            <button type="submit" className="btn-primary btn-sm btn">Start new session</button>
          </div>
        </form>
      )}
    </div>
  )
}
