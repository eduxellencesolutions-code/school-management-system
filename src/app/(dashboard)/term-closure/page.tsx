'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { CountdownDisplay, type Countdown } from '@/components/term/TermCountdown'
import PromotionBatchPanel from '@/components/promotion/PromotionBatchPanel'

type Row = Record<string, any>

// SESSION_END_FLOW: the final term of a session continues into session closure and new session setup.
const TITLE: Record<string, string> = {
  readiness: 'Academic readiness review',
  results_review: 'Final results review',
  close_term: 'Confirm and close the term',
  archive: 'Archive',
  next_term: 'Prepare the next term',
  session_review: 'Close the academic session',
  new_session: 'Create the new academic session',
  promotion: 'Student promotion',
  first_term: 'Prepare the first term',
  activate: 'Activate the new term',
}
const STEP_LABEL: Record<string, string> = { completed: 'Completed', in_progress: 'In progress', pending: 'Pending', needs_attention: 'Needs attention', optional: 'Optional' }
const STEP_CLASS: Record<string, string> = {
  completed: 'bg-green-100 text-green-800', in_progress: 'bg-blue-100 text-blue-800', pending: 'bg-slate-100 text-slate-700',
  needs_attention: 'bg-amber-100 text-amber-900', optional: 'bg-slate-50 text-slate-500',
}
const ITEM_LABEL: Record<string, string> = { complete: 'Completed', pending: 'Pending', attention: 'Needs attention', not_applicable: 'Not applicable' }
const ITEM_CLASS: Record<string, string> = {
  complete: 'bg-green-100 text-green-800', pending: 'bg-slate-100 text-slate-700', attention: 'bg-amber-100 text-amber-900', not_applicable: 'bg-slate-50 text-slate-500',
}
const RESPONSIBLE: Record<string, { who: string; link?: string }> = {
  scores_entered: { who: 'Subject teachers' },
  attendance_recorded: { who: 'Class teachers' },
  reports_generated: { who: 'Class teachers', link: '/reports' },
  reports_finalized: { who: 'School administrator', link: '/reports' },
  classes_submitted: { who: 'Class teachers', link: '/reports' },
  results_unlocked: { who: 'School administrator', link: '/reports/requests' },
}

function stepStatus(tr: Row | null, key: string): string {
  return ((tr?.steps ?? []) as Row[]).find((s) => s.key === key)?.status ?? 'pending'
}
function nextSessionName(prev: string): string {
  const m = prev.match(/(\d{4})\s*([\/-])\s*(\d{4})/)
  return m ? `${Number(m[1]) + 1}${m[2]}${Number(m[3]) + 1}` : ''
}

export default function TermClosurePage() {
  const supabase = createClient()
  const [cd, setCd] = useState<Countdown | null>(null)
  const [tr, setTr] = useState<Row | null>(null)
  const [items, setItems] = useState<Row[]>([])
  const [cand, setCand] = useState<Row | null>(null)
  const [review, setReview] = useState<Row | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ack, setAck] = useState(false)
  const [reason, setReason] = useState('')
  const [early, setEarly] = useState('')
  const [needReason, setNeedReason] = useState(false)
  const [needEarly, setNeedEarly] = useState(false)
  const [dates, setDates] = useState({ start: '', end: '', reason: '' })
  const [ns, setNs] = useState<{ name: string; start: string; end: string; terms: { name: string; start: string; end: string }[] }>({ name: '', start: '', end: '', terms: [] })

  const load = useCallback(async () => {
    const { data: c } = await supabase.rpc('get_term_countdown')
    setCd((c ?? null) as Countdown | null)
    const { data: t, error: e } = await supabase.rpc('get_academic_transition')
    if (e) { setError(e.message); setLoading(false); return }
    const tt = t as Row
    setTr(tt)
    const [r, k] = await Promise.all([supabase.rpc('get_term_readiness'), supabase.rpc('get_closure_checks')])
    setItems([...(((r.data as Row | null)?.items ?? []) as Row[]), ...(((k.data as Row | null)?.items ?? []) as Row[])])

    if (tt?.exists) {
      const final = tt.kind === 'session_end'
      const closed = stepStatus(tt, 'close_term') === 'completed'
      if (final && closed) {
        const { data: rv } = await supabase.rpc('get_session_review', { p_transition: tt.transition_id })
        setReview((rv ?? null) as Row | null)
      }
      if (final && stepStatus(tt, 'session_review') === 'completed' && stepStatus(tt, 'new_session') !== 'completed' && tt.session_id) {
        const [{ data: oldTerms }, { data: oldSession }] = await Promise.all([
          supabase.from('terms').select('name').eq('session_id', tt.session_id).order('start_date'),
          supabase.from('academic_sessions').select('name').eq('id', tt.session_id).maybeSingle(),
        ])
        setNs((prev) => prev.terms.length > 0 ? prev : {
          ...prev,
          name: prev.name || nextSessionName(String(oldSession?.name ?? '')),
          terms: ((oldTerms ?? []) as Row[]).length > 0 ? (oldTerms as Row[]).map((x) => ({ name: x.name, start: '', end: '' })) : [{ name: 'First Term', start: '', end: '' }],
        })
      }
      const candidateStep = final ? stepStatus(tt, 'new_session') === 'completed' : closed
      if (candidateStep) {
        const { data: n } = await supabase.rpc('get_next_term_candidate', { p_transition: tt.transition_id })
        const nn = (n ?? null) as Row | null
        setCand(nn)
        if (nn?.found) setDates((d) => ({ ...d, start: nn.term.start_date ?? '', end: nn.term.end_date ?? '' }))
      }
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => { void load() }, [load])

  async function run(fn: () => PromiseLike<{ data: any; error: { message: string } | null }>, ok?: string) {
    setBusy(true)
    const { data, error: err } = await fn()
    setBusy(false)
    if (err) { toast.error(err.message); return null }
    if (ok) toast.success(ok)
    return data
  }

  async function start() {
    const d = await run(() => supabase.rpc('start_academic_transition'), 'Term closure started')
    if (d) await load()
  }
  async function confirmStep(step: string) {
    const d = await run(() => supabase.rpc('confirm_transition_step', { p_transition: tr?.transition_id, p_step: step, p_note: null }), 'Saved')
    if (d) { setAck(false); await load() }
  }
  async function setKind(kind: string) {
    const d = await run(() => supabase.rpc('set_transition_kind', { p_transition: tr?.transition_id, p_kind: kind }))
    if (d) await load()
  }
  async function closeTerm() {
    const d: Row | null = await run(() => supabase.rpc('close_term_wizard', { p_transition: tr?.transition_id, p_reason: reason || null, p_early_reason: early || null }))
    if (!d) return
    if (d.requires_early_reason) { setNeedEarly(true); toast.error('This term has not reached its end date. Give a reason to close it early.'); return }
    if (d.requires_reason) { setNeedReason(true); toast.error('Some records are incomplete. Give a reason to close the term anyway.'); return }
    if (!d.closed) { toast.error('The term could not be closed. Resolve the blockers and try again.'); return }
    toast.success('Term closed and archived')
    setAck(false); setNeedReason(false); setNeedEarly(false)
    await load()
  }
  async function closeSession() {
    const d: Row | null = await run(() => supabase.rpc('close_session_wizard', { p_transition: tr?.transition_id }))
    if (!d) return
    if (!d.closed) {
      const msg = ((d.blockers ?? []) as Row[]).map((b) => b.message).join('; ')
      toast.error(msg || 'The session could not be closed.')
      return
    }
    toast.success('Academic session closed')
    setAck(false)
    await load()
  }
  async function createSession(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await fetch('/api/term-closure/new-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transition_id: tr?.transition_id, name: ns.name, start_date: ns.start || null, end_date: ns.end || null,
        terms: ns.terms.filter((t) => t.name.trim()).map((t) => ({ name: t.name, start_date: t.start || null, end_date: t.end || null })),
      }),
    })
    const json = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { toast.error(json.error || 'Could not create the session'); return }
    toast.success('New academic session created')
    await load()
  }
  async function saveDates(e: React.FormEvent) {
    e.preventDefault()
    if (!cand?.found) return
    const d = await run(() => supabase.rpc('set_term_dates', { p_term_id: cand.term.id, p_start: dates.start || null, p_end: dates.end, p_reason: dates.reason || null }), 'Dates saved')
    if (d) { setDates((x) => ({ ...x, reason: '' })); await load() }
  }
  async function activate() {
    const d = await run(() => supabase.rpc('activate_next_term', { p_transition: tr?.transition_id, p_term: cand?.term?.id }), 'The new term is now active. Your countdown has been updated.')
    if (d) await load()
  }

  if (loading) return <div className="flex items-center gap-2 p-6 text-sm text-slate-600"><Loader2 size={14} className="animate-spin" /> Loading</div>
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>

  const started = !!tr?.exists
  const isFinal = tr?.kind === 'session_end'
  const closed = stepStatus(tr, 'close_term') === 'completed'
  const sessionClosed = stepStatus(tr, 'session_review') === 'completed'
  const newSessionDone = stepStatus(tr, 'new_session') === 'completed'
  const setupKey = isFinal ? 'first_term' : 'next_term'
  const incomplete = items.some((i) => i.status === 'pending' || i.status === 'attention')
  const summary = (tr?.summary ?? {}) as Row

  const setupCard = (number: number, title: string) => (
    <div className="card p-5 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-ink">{number}. {title}</h2>
      {cand?.found ? (
        <>
          <p className="text-sm text-ink-muted">Term: <span className="font-medium text-ink">{cand.term.name}</span>. Your classes, students, teacher assignments and subjects carry over automatically. Confirm its dates below.</p>
          <form onSubmit={saveDates} className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-3">
              <label className="text-sm">Start date<input type="date" className="input mt-1 block" value={dates.start} onChange={(e) => setDates({ ...dates, start: e.target.value })} /></label>
              <label className="text-sm">End date<input type="date" required className="input mt-1 block" value={dates.end} onChange={(e) => setDates({ ...dates, end: e.target.value })} /></label>
            </div>
            <label className="text-sm">Reason (required when you change an existing end date)
              <input className="input mt-1 block w-full" value={dates.reason} onChange={(e) => setDates({ ...dates, reason: e.target.value })} />
            </label>
            <div><button className="btn btn-secondary btn-sm" disabled={busy || !dates.end}>Save dates</button></div>
          </form>
          <p className="text-xs text-ink-muted">Also review: school holidays, classes and class arms, returning students, new admissions, teacher and subject assignments, assessment and attendance settings, and communication settings.</p>
          {stepStatus(tr, setupKey) !== 'completed' ? (
            <div><button className="btn-primary btn btn-sm" disabled={busy || !cand.term.end_date} onClick={() => confirmStep(setupKey)}>I have reviewed this setup</button></div>
          ) : <p className="text-sm text-green-700">Setup confirmed.</p>}
        </>
      ) : (
        <p className="text-sm text-ink-muted">No later term exists yet. <Link href="/settings/academic" className="underline">Create it</Link>, then return here.</p>
      )}
    </div>
  )

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="page-title mb-1">Term closure</h1>
        <p className="page-subtitle">A guided checklist for closing the term, preserving its records and preparing what comes next. Nothing is closed until you confirm.</p>
      </div>

      {cd && <CountdownDisplay data={cd} />}

      {!started && (
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Start term closure</h2>
          <p className="text-sm text-ink-muted">Starting creates a saved checklist. You can leave and return at any time and your progress is kept.</p>
          <button className="btn-primary btn btn-sm" onClick={start} disabled={busy || !cd?.term_id}>START TERM CLOSURE WIZARD</button>
        </div>
      )}

      {started && (
        <>
          <div className="card p-5 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold text-ink">Academic transition progress</h2>
              <span className="text-sm font-semibold text-ink">{tr?.percent ?? 0}%</span>
            </div>
            <div className="h-2 w-full rounded bg-slate-100"><div className="h-2 rounded bg-slate-900" style={{ width: `${tr?.percent ?? 0}%` }} /></div>
            <ul className="space-y-1">
              {((tr?.steps ?? []) as Row[]).map((s) => (
                <li key={s.key} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${STEP_CLASS[s.status] ?? ''}`}>{STEP_LABEL[s.status] ?? s.status}</span>
                  <span className="text-ink">{TITLE[s.key] ?? s.key}</span>
                </li>
              ))}
            </ul>
            {!closed && (
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={isFinal} onChange={(e) => setKind(e.target.checked ? 'session_end' : 'term_end')} />
                This is the final term of the academic session
              </label>
            )}
          </div>

          <div className="card p-5 flex flex-col gap-3" id="readiness">
            <h2 className="text-sm font-semibold text-ink">1. Academic readiness review</h2>
            <ul className="space-y-2">
              {items.map((i) => {
                const r = RESPONSIBLE[i.key] ?? (String(i.key).startsWith('domain_') ? { who: 'Class teachers' } : undefined)
                return (
                  <li key={i.key} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${ITEM_CLASS[i.status] ?? ''}`}>{ITEM_LABEL[i.status] ?? i.status}</span>
                    <span className="font-medium text-ink">{i.label}</span>
                    <span className="text-ink-muted">{i.detail}</span>
                    {r && i.status !== 'complete' && i.status !== 'not_applicable' && <span className="text-xs text-ink-muted">Responsible: {r.who}</span>}
                    {r?.link && i.status !== 'complete' && i.status !== 'not_applicable' && <Link href={r.link} className="text-xs underline">Open</Link>}
                  </li>
                )
              })}
              {items.length === 0 && <li className="text-sm text-ink-muted">Nothing to check yet.</li>}
            </ul>
            {stepStatus(tr, 'readiness') !== 'completed' && (
              <div><button className="btn-primary btn btn-sm" disabled={busy} onClick={() => confirmStep('readiness')}>I have reviewed the readiness checks</button></div>
            )}
          </div>

          {stepStatus(tr, 'readiness') === 'completed' && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">2. Final results review</h2>
              <p className="text-sm text-ink-muted">Review class results, subject results, report cards, teacher and principal remarks, and corrections before archiving.</p>
              <div className="flex flex-wrap gap-3 text-sm">
                <Link href="/reports" className="underline">Open report cards</Link>
                <Link href="/reports/requests" className="underline">Open result requests</Link>
              </div>
              {stepStatus(tr, 'results_review') !== 'completed' ? (
                <>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                    <span>I have reviewed the results for this term and they are ready to be finalised.</span>
                  </label>
                  <div><button className="btn-primary btn btn-sm" disabled={busy || !ack} onClick={() => confirmStep('results_review')}>Confirm results review</button></div>
                </>
              ) : <p className="text-sm text-green-700">Results review confirmed.</p>}
            </div>
          )}

          {stepStatus(tr, 'results_review') === 'completed' && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">3. Confirm and close the term</h2>
              {!closed ? (
                <>
                  <p className="text-sm text-ink-muted">
                    Closing preserves every score, report card, attendance record and rating for this term. They stay readable and can only be changed through an approved correction.
                  </p>
                  {(incomplete || needReason) && (
                    <label className="text-sm">Reason for closing with incomplete records (at least 10 characters)
                      <textarea className="input mt-1 block w-full" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
                    </label>
                  )}
                  {needEarly && (
                    <label className="text-sm">This term has not reached its end date. Reason for closing early (at least 10 characters)
                      <textarea className="input mt-1 block w-full" rows={2} value={early} onChange={(e) => setEarly(e.target.value)} />
                    </label>
                  )}
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                    <span>I confirm that I want to close this term.</span>
                  </label>
                  <div><button className="btn-primary btn btn-sm" disabled={busy || !ack} onClick={closeTerm}>CONFIRM AND CLOSE TERM</button></div>
                </>
              ) : (
                <p className="text-sm text-green-700">{cd?.term_name ?? 'The term'} is closed and its records are preserved.</p>
              )}
            </div>
          )}

          {closed && (
            <div className="card p-5 flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink">4. Archive</h2>
              <p className="text-sm text-ink-muted">The term&apos;s academic records have been preserved. Snapshot taken at closure:</p>
              <dl className="grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-ink-muted">Classes</dt><dd>{summary.classes ?? 0}</dd>
                <dt className="text-ink-muted">Active students</dt><dd>{summary.students ?? 0}</dd>
                <dt className="text-ink-muted">Report cards (locked)</dt><dd>{summary.reports_locked ?? 0} of {summary.reports ?? 0}</dd>
                <dt className="text-ink-muted">Score records</dt><dd>{summary.scores ?? 0}</dd>
                <dt className="text-ink-muted">Attendance records</dt><dd>{summary.attendance ?? 0}</dd>
                <dt className="text-ink-muted">Outstanding issues at closure</dt><dd>{tr?.exception ? 'Yes, closed with a recorded reason' : '0'}</dd>
              </dl>
            </div>
          )}

          {closed && !isFinal && setupCard(5, 'Prepare the next term')}
          {closed && !isFinal && stepStatus(tr, 'next_term') === 'completed' && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">6. Activate {cand?.term?.name ?? 'the next term'}</h2>
              {stepStatus(tr, 'activate') !== 'completed' ? (
                <>
                  <p className="text-sm text-ink-muted">Activating makes it your current term. The dashboard countdown moves to its end date and class submissions open for it.</p>
                  <div><button className="btn-primary btn btn-sm" disabled={busy} onClick={activate}>Activate {cand?.term?.name ?? 'next term'}</button></div>
                </>
              ) : <p className="text-sm text-green-700">The next term is active. The wizard is complete.</p>}
            </div>
          )}

          {closed && isFinal && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">5. Close the academic session</h2>
              <p className="text-sm text-ink-muted">Congratulations. This was the final term of {review?.session_name ?? 'the session'}. Do not create another term. Review the session, then close it.</p>
              {review && (
                <dl className="grid grid-cols-2 gap-y-1 text-sm">
                  <dt className="text-ink-muted">Active students</dt><dd>{review.students}</dd>
                  <dt className="text-ink-muted">Classes</dt><dd>{review.classes}</dd>
                  <dt className="text-ink-muted">Students with scores in the final term</dt><dd>{review.students_with_scores}</dd>
                  <dt className="text-ink-muted">Students with no scores (incomplete records)</dt><dd>{review.students_without_scores}</dd>
                  <dt className="text-ink-muted">Terms in this session not yet closed</dt><dd>{review.open_terms}</dd>
                </dl>
              )}
              {!sessionClosed ? (
                <>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                    <span>I confirm that I want to close this academic session. Its records stay preserved.</span>
                  </label>
                  <div><button className="btn-primary btn btn-sm" disabled={busy || !ack} onClick={closeSession}>CONFIRM AND CLOSE SESSION</button></div>
                </>
              ) : <p className="text-sm text-green-700">The academic session is closed.</p>}
            </div>
          )}

          {closed && isFinal && sessionClosed && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">6. Create the new academic session</h2>
              {!newSessionDone ? (
                <form onSubmit={createSession} className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-3">
                    <label className="text-sm">Session name<input required className="input mt-1 block" value={ns.name} onChange={(e) => setNs({ ...ns, name: e.target.value })} placeholder="e.g. 2027/2028" /></label>
                    <label className="text-sm">Opening date<input type="date" className="input mt-1 block" value={ns.start} onChange={(e) => setNs({ ...ns, start: e.target.value })} /></label>
                    <label className="text-sm">Closing date (if known)<input type="date" className="input mt-1 block" value={ns.end} onChange={(e) => setNs({ ...ns, end: e.target.value })} /></label>
                  </div>
                  <p className="text-xs text-ink-muted">Terms follow the previous session. Rename them, or clear a name to skip it. Every term you keep needs an end date.</p>
                  {ns.terms.map((t, i) => (
                    <div key={i} className="grid gap-2 md:grid-cols-3">
                      <input className="input" placeholder="Term name" value={t.name} onChange={(e) => setNs({ ...ns, terms: ns.terms.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} />
                      <input type="date" className="input" value={t.start} onChange={(e) => setNs({ ...ns, terms: ns.terms.map((x, j) => j === i ? { ...x, start: e.target.value } : x) })} />
                      <input type="date" className="input" value={t.end} onChange={(e) => setNs({ ...ns, terms: ns.terms.map((x, j) => j === i ? { ...x, end: e.target.value } : x) })} />
                    </div>
                  ))}
                  <div><button className="btn-primary btn btn-sm" disabled={busy || !ns.name.trim()}>Create new session</button></div>
                </form>
              ) : <p className="text-sm text-green-700">The new academic session has been created.</p>}
            </div>
          )}

          {closed && isFinal && newSessionDone && (
            <div className="card p-5 flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink">7. Student promotion</h2>
              <p className="text-sm text-ink-muted">Move students into their new classes with the existing promotion centre. Review the proposed moves for every class, change any student with a reason, then apply once. This step does not block activation.</p>
              <div><Link href="/promotion" className="text-sm underline">Open the promotion centre</Link></div>
              <PromotionBatchPanel transitionId={tr?.transition_id} />
            </div>
          )}

          {closed && isFinal && newSessionDone && setupCard(8, 'Prepare the first term of the new session')}

          {closed && isFinal && newSessionDone && stepStatus(tr, 'first_term') === 'completed' && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">9. Activate {cand?.term?.name ?? 'the first term'}</h2>
              {stepStatus(tr, 'activate') !== 'completed' ? (
                <>
                  <p className="text-sm text-ink-muted">Activating makes it your current term and starts the new session. The dashboard countdown moves to its end date.</p>
                  <div><button className="btn-primary btn btn-sm" disabled={busy} onClick={activate}>Activate {cand?.term?.name ?? 'first term'}</button></div>
                </>
              ) : <p className="text-sm text-green-700">The new session is active. The wizard is complete.</p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}