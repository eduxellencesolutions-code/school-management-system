'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { CountdownDisplay, type Countdown } from '@/components/term/TermCountdown'
import PromotionBatchPanel from '@/components/promotion/PromotionBatchPanel'

type Row = Record<string, any>

const STEP_CLASS: Record<string, string> = {
  completed: 'bg-green-100 text-green-800', in_progress: 'bg-blue-100 text-blue-800', pending: 'bg-slate-100 text-slate-700',
  needs_attention: 'bg-amber-100 text-amber-900', optional: 'bg-slate-50 text-slate-500',
}
const ITEM_CLASS: Record<string, string> = {
  complete: 'bg-green-100 text-green-800', pending: 'bg-slate-100 text-slate-700', attention: 'bg-amber-100 text-amber-900', not_applicable: 'bg-slate-50 text-slate-500',
}
const RESPONSIBLE_LINK: Record<string, { key: string; link?: string }> = {
  scores_entered: { key: 'resp_subject_teachers' },
  attendance_recorded: { key: 'resp_class_teachers' },
  reports_generated: { key: 'resp_class_teachers', link: '/reports' },
  reports_finalized: { key: 'resp_school_admin', link: '/reports' },
  classes_submitted: { key: 'resp_class_teachers', link: '/reports' },
  results_unlocked: { key: 'resp_school_admin', link: '/reports/requests' },
}

function stepStatus(tr: Row | null, key: string): string {
  return ((tr?.steps ?? []) as Row[]).find((s) => s.key === key)?.status ?? 'pending'
}
function nextSessionName(prev: string): string {
  const m = prev.match(/(\d{4})\s*([\/-])\s*(\d{4})/)
  return m ? `${Number(m[1]) + 1}${m[2]}${Number(m[3]) + 1}` : ''
}

export default function TermClosurePage() {
  const t = useTranslations('termClosure')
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
    const { data: trData, error: e } = await supabase.rpc('get_academic_transition')
    if (e) { setError(e.message); setLoading(false); return }
    const tt = trData as Row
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
    const d = await run(() => supabase.rpc('start_academic_transition'), t('toastClosureStarted'))
    if (d) await load()
  }
  async function confirmStep(step: string) {
    const d = await run(() => supabase.rpc('confirm_transition_step', { p_transition: tr?.transition_id, p_step: step, p_note: null }), t('toastSaved'))
    if (d) { setAck(false); await load() }
  }
  async function setKind(kind: string) {
    const d = await run(() => supabase.rpc('set_transition_kind', { p_transition: tr?.transition_id, p_kind: kind }))
    if (d) await load()
  }
  async function closeTerm() {
    const d: Row | null = await run(() => supabase.rpc('close_term_wizard', { p_transition: tr?.transition_id, p_reason: reason || null, p_early_reason: early || null }))
    if (!d) return
    if (d.requires_early_reason) { setNeedEarly(true); toast.error(t('toastEarlyReason')); return }
    if (d.requires_reason) { setNeedReason(true); toast.error(t('toastReasonIncomplete')); return }
    if (!d.closed) { toast.error(t('toastCouldNotClose')); return }
    toast.success(t('toastTermClosed'))
    setAck(false); setNeedReason(false); setNeedEarly(false)
    await load()
  }
  async function closeSession() {
    const d: Row | null = await run(() => supabase.rpc('close_session_wizard', { p_transition: tr?.transition_id }))
    if (!d) return
    if (!d.closed) {
      const msg = ((d.blockers ?? []) as Row[]).map((b) => b.message).join('; ')
      toast.error(msg || t('toastSessionCouldNotClose'))
      return
    }
    toast.success(t('toastSessionClosed'))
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
        terms: ns.terms.filter((t2) => t2.name.trim()).map((t2) => ({ name: t2.name, start_date: t2.start || null, end_date: t2.end || null })),
      }),
    })
    const json = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { toast.error(json.error || t('toastCouldNotCreateSession')); return }
    toast.success(t('toastSessionCreated'))
    await load()
  }
  async function saveDates(e: React.FormEvent) {
    e.preventDefault()
    if (!cand?.found) return
    const d = await run(() => supabase.rpc('set_term_dates', { p_term_id: cand.term.id, p_start: dates.start || null, p_end: dates.end, p_reason: dates.reason || null }), t('toastDatesSaved'))
    if (d) { setDates((x) => ({ ...x, reason: '' })); await load() }
  }
  async function activate() {
    const d = await run(() => supabase.rpc('activate_next_term', { p_transition: tr?.transition_id, p_term: cand?.term?.id }), t('toastActivated'))
    if (d) await load()
  }

  if (loading) return <div className="flex items-center gap-2 p-6 text-sm text-slate-600"><Loader2 size={14} className="animate-spin" /> {t('loading')}</div>
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>

  const started = !!tr?.exists
  const isFinal = tr?.kind === 'session_end'
  const closed = stepStatus(tr, 'close_term') === 'completed'
  const sessionClosed = stepStatus(tr, 'session_review') === 'completed'
  const newSessionDone = stepStatus(tr, 'new_session') === 'completed'
  const setupKey = isFinal ? 'first_term' : 'next_term'
  const incomplete = items.some((i) => i.status === 'pending' || i.status === 'attention')
  const summary = (tr?.summary ?? {}) as Row

  const titleOf = (key: string) => {
    const map: Record<string, string> = {
      readiness: t('title_readiness'), results_review: t('title_results_review'), close_term: t('title_close_term'),
      archive: t('title_archive'), next_term: t('title_next_term'), session_review: t('title_session_review'),
      new_session: t('title_new_session'), promotion: t('title_promotion'), first_term: t('title_first_term'), activate: t('title_activate'),
    }
    return map[key] ?? key
  }
  const stepLabelOf = (status: string) => {
    const map: Record<string, string> = {
      completed: t('step_completed'), in_progress: t('step_in_progress'), pending: t('step_pending'),
      needs_attention: t('step_needs_attention'), optional: t('step_optional'),
    }
    return map[status] ?? status
  }
  const itemLabelOf = (status: string) => {
    const map: Record<string, string> = {
      complete: t('item_complete'), pending: t('item_pending'), attention: t('item_attention'), not_applicable: t('item_not_applicable'),
    }
    return map[status] ?? status
  }
  const respWho = (key: string) => {
    const entry = RESPONSIBLE_LINK[key] ?? (String(key).startsWith('domain_') ? { key: 'resp_class_teachers' } : undefined)
    if (!entry) return null
    return { who: t(entry.key as any), link: entry.link }
  }

  const setupCard = (number: number, title: string) => (
    <div className="card p-5 flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-ink">{number}. {title}</h2>
      {cand?.found ? (
        <>
          <p className="text-sm text-ink-muted">{t('setupCardBody', { name: cand.term.name })}</p>
          <form onSubmit={saveDates} className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-3">
              <label className="text-sm">{t('startDate')}<input type="date" className="input mt-1 block" value={dates.start} onChange={(e) => setDates({ ...dates, start: e.target.value })} /></label>
              <label className="text-sm">{t('endDate')}<input type="date" required className="input mt-1 block" value={dates.end} onChange={(e) => setDates({ ...dates, end: e.target.value })} /></label>
            </div>
            <label className="text-sm">{t('reasonChange')}
              <input className="input mt-1 block w-full" value={dates.reason} onChange={(e) => setDates({ ...dates, reason: e.target.value })} />
            </label>
            <div><button className="btn btn-secondary btn-sm" disabled={busy || !dates.end}>{t('btnSaveDates')}</button></div>
          </form>
          <p className="text-xs text-ink-muted">{t('setupCardReview')}</p>
          {stepStatus(tr, setupKey) !== 'completed' ? (
            <div><button className="btn-primary btn btn-sm" disabled={busy || !cand.term.end_date} onClick={() => confirmStep(setupKey)}>{t('btnSetupReviewed')}</button></div>
          ) : <p className="text-sm text-green-700">{t('alreadySetupConfirmed')}</p>}
        </>
      ) : (
        <p className="text-sm text-ink-muted">{t('setupCardNoLaterTerm')} <Link href="/settings/academic" className="underline">{t('setupCardCreateIt')}</Link>{t('setupCardReturnHere')}</p>
      )}
    </div>
  )

  const candName = cand?.term?.name ?? t('nextTermName')

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="page-title mb-1">{t('title')}</h1>
        <p className="page-subtitle">{t('subtitle')}</p>
      </div>

      {cd && <CountdownDisplay data={cd} />}

      {!started && (
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">{t('startCardTitle')}</h2>
          <p className="text-sm text-ink-muted">{t('startCardBody')}</p>
          <button className="btn-primary btn btn-sm" onClick={start} disabled={busy || !cd?.term_id}>{t('btnStartClosure')}</button>
        </div>
      )}

      {started && (
        <>
          <div className="card p-5 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold text-ink">{t('progressTitle')}</h2>
              <span className="text-sm font-semibold text-ink">{tr?.percent ?? 0}%</span>
            </div>
            <div className="h-2 w-full rounded bg-slate-100"><div className="h-2 rounded bg-slate-900" style={{ width: `${tr?.percent ?? 0}%` }} /></div>
            <ul className="space-y-1">
              {((tr?.steps ?? []) as Row[]).map((s) => (
                <li key={s.key} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${STEP_CLASS[s.status] ?? ''}`}>{stepLabelOf(s.status)}</span>
                  <span className="text-ink">{titleOf(s.key)}</span>
                </li>
              ))}
            </ul>
            {!closed && (
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={isFinal} onChange={(e) => setKind(e.target.checked ? 'session_end' : 'term_end')} />
                {t('checkboxFinalTerm')}
              </label>
            )}
          </div>

          <div className="card p-5 flex flex-col gap-3" id="readiness">
            <h2 className="text-sm font-semibold text-ink">{t('h1')}</h2>
            <ul className="space-y-2">
              {items.map((i) => {
                const r = respWho(i.key)
                return (
                  <li key={i.key} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${ITEM_CLASS[i.status] ?? ''}`}>{itemLabelOf(i.status)}</span>
                    <span className="font-medium text-ink">{i.label}</span>
                    <span className="text-ink-muted">{i.detail}</span>
                    {r && i.status !== 'complete' && i.status !== 'not_applicable' && <span className="text-xs text-ink-muted">{t('responsibleLabel', { who: r.who })}</span>}
                    {r?.link && i.status !== 'complete' && i.status !== 'not_applicable' && <Link href={r.link} className="text-xs underline">{t('open')}</Link>}
                  </li>
                )
              })}
              {items.length === 0 && <li className="text-sm text-ink-muted">{t('nothingToCheck')}</li>}
            </ul>
            {stepStatus(tr, 'readiness') !== 'completed' && (
              <div><button className="btn-primary btn btn-sm" disabled={busy} onClick={() => confirmStep('readiness')}>{t('btnConfirmReadiness')}</button></div>
            )}
          </div>

          {stepStatus(tr, 'readiness') === 'completed' && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">{t('h2')}</h2>
              <p className="text-sm text-ink-muted">{t('resultsReviewBody')}</p>
              <div className="flex flex-wrap gap-3 text-sm">
                <Link href="/reports" className="underline">{t('openReportCards')}</Link>
                <Link href="/reports/requests" className="underline">{t('openResultRequests')}</Link>
              </div>
              {stepStatus(tr, 'results_review') !== 'completed' ? (
                <>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                    <span>{t('checkboxResults')}</span>
                  </label>
                  <div><button className="btn-primary btn btn-sm" disabled={busy || !ack} onClick={() => confirmStep('results_review')}>{t('btnConfirmResultsReview')}</button></div>
                </>
              ) : <p className="text-sm text-green-700">{t('alreadyResultsConfirmed')}</p>}
            </div>
          )}

          {stepStatus(tr, 'results_review') === 'completed' && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">{t('h3')}</h2>
              {!closed ? (
                <>
                  <p className="text-sm text-ink-muted">{t('closeTermBody')}</p>
                  {(incomplete || needReason) && (
                    <label className="text-sm">{t('reasonPrompt')}
                      <textarea className="input mt-1 block w-full" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
                    </label>
                  )}
                  {needEarly && (
                    <label className="text-sm">{t('earlyPrompt')}
                      <textarea className="input mt-1 block w-full" rows={2} value={early} onChange={(e) => setEarly(e.target.value)} />
                    </label>
                  )}
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                    <span>{t('checkboxCloseTerm')}</span>
                  </label>
                  <div><button className="btn-primary btn btn-sm" disabled={busy || !ack} onClick={closeTerm}>{t('btnConfirmTermClose')}</button></div>
                </>
              ) : (
                <p className="text-sm text-green-700">{t('archiveClosedTerm', { term: cd?.term_name ?? t('archiveTheTerm') })}</p>
              )}
            </div>
          )}

          {closed && (
            <div className="card p-5 flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink">{t('h4')}</h2>
              <p className="text-sm text-ink-muted">{t('archivePreserved')}</p>
              <dl className="grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-ink-muted">{t('archiveClasses')}</dt><dd>{summary.classes ?? 0}</dd>
                <dt className="text-ink-muted">{t('archiveActiveStudents')}</dt><dd>{summary.students ?? 0}</dd>
                <dt className="text-ink-muted">{t('archiveReportCardsLocked')}</dt><dd>{t('archiveOf', { locked: summary.reports_locked ?? 0, total: summary.reports ?? 0 })}</dd>
                <dt className="text-ink-muted">{t('archiveScoreRecords')}</dt><dd>{summary.scores ?? 0}</dd>
                <dt className="text-ink-muted">{t('archiveAttendanceRecords')}</dt><dd>{summary.attendance ?? 0}</dd>
                <dt className="text-ink-muted">{t('archiveOutstanding')}</dt><dd>{tr?.exception ? t('archiveOutstandingYes') : t('archiveOutstandingZero')}</dd>
              </dl>
            </div>
          )}

          {closed && !isFinal && setupCard(5, t('title_next_term'))}
          {closed && !isFinal && stepStatus(tr, 'next_term') === 'completed' && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">{t('activateHeading', { name: candName })}</h2>
              {stepStatus(tr, 'activate') !== 'completed' ? (
                <>
                  <p className="text-sm text-ink-muted">{t('activateNextBody')}</p>
                  <div><button className="btn-primary btn btn-sm" disabled={busy} onClick={activate}>{t('activateButton', { name: candName })}</button></div>
                </>
              ) : <p className="text-sm text-green-700">{t('alreadyNextActive')}</p>}
            </div>
          )}

          {closed && isFinal && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">{t('h5_session')}</h2>
              <p className="text-sm text-ink-muted">{t('sessionCloseBody', { session: review?.session_name ?? t('sessionCloseTheSession') })}</p>
              {review && (
                <dl className="grid grid-cols-2 gap-y-1 text-sm">
                  <dt className="text-ink-muted">{t('sessionActiveStudents')}</dt><dd>{review.students}</dd>
                  <dt className="text-ink-muted">{t('sessionClasses')}</dt><dd>{review.classes}</dd>
                  <dt className="text-ink-muted">{t('sessionStudentsWithScores')}</dt><dd>{review.students_with_scores}</dd>
                  <dt className="text-ink-muted">{t('sessionStudentsWithoutScores')}</dt><dd>{review.students_without_scores}</dd>
                  <dt className="text-ink-muted">{t('sessionOpenTerms')}</dt><dd>{review.open_terms}</dd>
                </dl>
              )}
              {!sessionClosed ? (
                <>
                  <label className="flex items-start gap-2 text-sm text-ink">
                    <input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                    <span>{t('checkboxCloseSession')}</span>
                  </label>
                  <div><button className="btn-primary btn btn-sm" disabled={busy || !ack} onClick={closeSession}>{t('btnConfirmSessionClose')}</button></div>
                </>
              ) : <p className="text-sm text-green-700">{t('alreadySessionClosed')}</p>}
            </div>
          )}

          {closed && isFinal && sessionClosed && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">{t('h6_new_session')}</h2>
              {!newSessionDone ? (
                <form onSubmit={createSession} className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-3">
                    <label className="text-sm">{t('newSessionName')}<input required className="input mt-1 block" value={ns.name} onChange={(e) => setNs({ ...ns, name: e.target.value })} placeholder={t('newSessionNamePh')} /></label>
                    <label className="text-sm">{t('newSessionOpening')}<input type="date" className="input mt-1 block" value={ns.start} onChange={(e) => setNs({ ...ns, start: e.target.value })} /></label>
                    <label className="text-sm">{t('newSessionClosing')}<input type="date" className="input mt-1 block" value={ns.end} onChange={(e) => setNs({ ...ns, end: e.target.value })} /></label>
                  </div>
                  <p className="text-xs text-ink-muted">{t('newSessionTermsNote')}</p>
                  {ns.terms.map((tm, i) => (
                    <div key={i} className="grid gap-2 md:grid-cols-3">
                      <input className="input" placeholder={t('newSessionTermNamePh')} value={tm.name} onChange={(e) => setNs({ ...ns, terms: ns.terms.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} />
                      <input type="date" className="input" value={tm.start} onChange={(e) => setNs({ ...ns, terms: ns.terms.map((x, j) => j === i ? { ...x, start: e.target.value } : x) })} />
                      <input type="date" className="input" value={tm.end} onChange={(e) => setNs({ ...ns, terms: ns.terms.map((x, j) => j === i ? { ...x, end: e.target.value } : x) })} />
                    </div>
                  ))}
                  <div><button className="btn-primary btn btn-sm" disabled={busy || !ns.name.trim()}>{t('btnCreateSession')}</button></div>
                </form>
              ) : <p className="text-sm text-green-700">{t('alreadyNewSessionCreated')}</p>}
            </div>
          )}

          {closed && isFinal && newSessionDone && (
            <div className="card p-5 flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink">{t('h7_promotion')}</h2>
              <p className="text-sm text-ink-muted">{t('promotionBody')}</p>
              <div><Link href="/promotion" className="text-sm underline">{t('openPromotionCentre')}</Link></div>
              <PromotionBatchPanel transitionId={tr?.transition_id} />
            </div>
          )}

          {closed && isFinal && newSessionDone && setupCard(8, t('title_first_term'))}

          {closed && isFinal && newSessionDone && stepStatus(tr, 'first_term') === 'completed' && (
            <div className="card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">{t('activateHeading', { name: cand?.term?.name ?? t('firstTermName') })}</h2>
              {stepStatus(tr, 'activate') !== 'completed' ? (
                <>
                  <p className="text-sm text-ink-muted">{t('activateFirstBody')}</p>
                  <div><button className="btn-primary btn btn-sm" disabled={busy} onClick={activate}>{t('activateButton', { name: cand?.term?.name ?? t('firstTermName') })}</button></div>
                </>
              ) : <p className="text-sm text-green-700">{t('alreadyNewSessionActive')}</p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}
