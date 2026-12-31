'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { CampusSummary } from '@/components/ai-setup/CampusEditor'
import UniDraftPanel from './UniDraftPanel'
import SetupProgressPanel from './SetupProgressPanel'
import SetupTasksPanel from '@/components/ai-setup/SetupTasksPanel'
import { useTranslations as useTx } from 'next-intl'

type Msg = { role: 'user' | 'assistant'; content: string }
type Gap = { stage: string; kind: 'missing' | 'conflict'; question: string }
type Draft = Record<string, any>
type Session = { id: string; flow?: string; reviewUrl?: string | null; status: string; planId: string | null; messages: Msg[]; draft: Draft; gaps: Gap[] }

const buildCOPY = (tx: (key: any) => string) => ({
  k12: {
    title: tx('setUpYourSchoolWith'),
    lead: 'Tell the assistant about your school in your own words. It will ask for anything missing, then prepare a plan for you to review. Nothing is saved to your school until you approve it.',
    describe: 'Describe your school. Do not enter student names, passwords or keys. Nothing is saved until you approve the plan.',
    example: 'For example: "We run junior secondary only. Our session is 2027/2028 and JSS 1 has arms A and B."',
    confirm: 'Close this setup conversation and start a new one? Nothing already applied to your school is affected.',
  },
  university: {
    title: tx('setUpYourInstitutionWith'),
    lead: 'Tell the assistant about your faculties, departments, programmes and academic calendar in your own words. It will ask for anything missing, then prepare a plan for you to review. Nothing is saved to your institution until you approve it.',
    describe: 'Describe your institution. Do not enter student names, passwords or keys. Nothing is saved until you approve the plan.',
    example: 'For example: "We have a Faculty of Science with a Department of Chemistry that offers B.Sc. Chemistry, a four-year programme. Our 2027/2028 session has a first and a second semester, and we run levels 100 to 400."',
    confirm: 'Close this setup conversation and start a new one? Nothing already applied to your institution is affected.',
  },
} as const)

const btn = 'rounded bg-brand-500 text-white text-sm font-medium px-3 py-1.5 disabled:opacity-60'
const btn2 = 'rounded border border-surface-200 text-sm px-3 py-1.5 disabled:opacity-60'

async function post(url: string, body: unknown) {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = await res.json().catch(() => ({}))
    return { status: res.status, j: j as any }
  } catch {
    return { status: 0, j: { ok: false, error: 'Could not reach the server. Check your connection.' } as any }
  }
}

function DraftPanel({ draft, gaps }: { draft: Draft; gaps: Gap[] }) {
  const tx = useTx('auto.dashboardSettingsAiSetupPage')
  const classes: any[] = draft.classes ?? []
  const terms: any[] = draft.calendar?.terms ?? []
  const comps: any[] = draft.assessment?.components ?? []
  const subjects: any[] = draft.subjects ?? []
  const empty = !draft.levels?.length && !draft.calendar && !classes.length && !draft.assessment && !subjects.length && !draft.campuses?.mode
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{tx('whatIHaveSoFar')}</h2>
        {empty && <p className="text-ink-muted text-xs">{tx('nothingRecordedYet')}</p>}
        <CampusSummary c={draft.campuses} />
        {draft.levels?.length > 0 && <p><span className="font-medium">{tx('levels')}</span> {draft.levels.map((l: string) => l.toUpperCase()).join(', ')}</p>}
        {draft.calendar && (
          <div>
            <p><span className="font-medium">{tx('session')}</span> {draft.calendar.session_name ?? 'not given'}</p>
            {terms.map((t, i) => (
              <p key={i} className="text-xs text-ink-muted">{t.name ?? `Term ${i + 1}`}: {t.start_date ?? '?'} {tx('to')} {t.end_date ?? '?'}</p>
            ))}
          </div>
        )}
        {classes.length > 0 && (
          <div>
            <p className="font-medium">{tx('classes')}</p>
            {classes.map((c, i) => (
              <p key={i} className="text-xs text-ink-muted">
                {c.name}: {c.arms === undefined ? 'arms not stated' : c.arms.length ? `arms ${c.arms.join(', ')}` : 'no arms'}
              </p>
            ))}
          </div>
        )}
        {draft.assessment && (
          <div>
            <p><span className="font-medium">{tx('scoring')}</span> {draft.assessment.name ?? 'unnamed'}</p>
            {comps.map((c, i) => <p key={i} className="text-xs text-ink-muted">{c.name ?? '?'}: {c.max_score ?? '?'}</p>)}
          </div>
        )}
        {subjects.length > 0 && (
          <div>
            <p className="font-medium">{tx('subjects')}</p>
            {subjects.map((s, i) => (
              <p key={i} className="text-xs text-ink-muted">
                {s.name}{s.levels?.length ? ` (${s.levels.map((l: string) => l.toUpperCase()).join(', ')})` : ''}
              </p>
            ))}
          </div>
        )}
      </div>
      <div className="card p-4 flex flex-col gap-2">
        <h2 className="font-semibold text-ink">{tx('stillNeeded')}</h2>
        {gaps.length === 0 ? (
          <p className="text-xs text-green-700">{tx('nothingIsMissingYouCan')}</p>
        ) : (
          gaps.map((g, i) => (
            <p key={i} className={`text-xs ${g.kind === 'conflict' ? 'text-amber-700' : 'text-ink-muted'}`}>
              {g.kind === 'conflict' ? tx('check') : ''}{g.question}
            </p>
          ))
        )}
      </div>
    </div>
  )
}

export default function AiSetupChatPage() {
  const tx = useTx('auto.dashboardSettingsAiSetupPage')
  const COPY = buildCOPY(tx)
  const [loading, setLoading] = useState(true)
  const [disabled, setDisabled] = useState(false)
  const [flow, setFlow] = useState<'k12' | 'university'>('k12')
  const [state, setState] = useState<Session | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reviewUrl, setReviewUrl] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const isUni = (state?.flow ?? flow) === 'university'
  const copy = isUni ? COPY.university : COPY.k12

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/ai-setup/session', { cache: 'no-store' })
      if (res.status === 404) { setDisabled(true); return }
      const j = await res.json()
      if ((j.session?.flow ?? j.flow) === 'solo_teacher') { window.location.replace('/settings/ai-setup/solo'); return }
      if (!j.ok) { setError(j.error ?? tx('couldNotLoadYourSetup')); return }
      setFlow((j.session?.flow ?? j.flow) === 'university' ? 'university' : 'k12')
      setState(j.session)
      setReviewUrl(j.session?.reviewUrl ?? null)
    } catch {
      setError(tx('couldNotReachTheServer'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [state?.messages.length])

  async function start() {
    setError(null)
    const { j } = await post('/api/ai-setup/session', { action: 'start' })
    if (!j.ok) { setError(j.error ?? tx('couldNotStartANew')); return }
    setState(j.session)
    setReviewUrl(null)
  }

  async function startOver() {
    if (!state) return
    if (!window.confirm(copy.confirm)) return
    const { j } = await post('/api/ai-setup/session', { action: 'abandon', sessionId: state.id })
    if (!j.ok) { setError(j.error ?? tx('couldNotCloseThisSetup')); return }
    await start()
  }

  async function send(override?: string) {
    const text = (override ?? input).trim()
    if (!text || sending || !state) return
    setSending(true)
    setError(null)
    setInput('')
    setState((s) => (s ? { ...s, messages: [...s.messages, { role: 'user', content: text }] } : s))
    const { j } = await post('/api/ai-setup/chat', { sessionId: state.id, message: text })
    if (!j.ok) {
      setState((s) => (s ? { ...s, messages: s.messages.slice(0, -1) } : s))
      setInput(text)
      setError(j.error ?? tx('somethingWentWrong'))
    } else {
      setState((s) => (s ? { ...s, messages: [...s.messages, { role: 'assistant', content: j.reply }], draft: j.draft, gaps: j.gaps } : s))
    }
    setSending(false)
  }

  async function createPlan() {
    if (!state || sending) return
    setSending(true)
    setError(null)
    const { j } = await post('/api/ai-setup/chat', { sessionId: state.id, finalize: true })
    if (!j.ok) {
      setError(j.error ?? tx('couldNotCreateThePlan'))
      if (Array.isArray(j.gaps) && j.gaps.length) setState((s) => (s ? { ...s, gaps: j.gaps } : s))
    } else {
      setReviewUrl(j.reviewUrl)
      setState((s) => (s ? { ...s, status: 'plan_ready', planId: j.planId, reviewUrl: j.reviewUrl } : s))
    }
    setSending(false)
  }

  if (disabled) return <p className="text-sm text-ink-muted">{tx('setupAssistanceIsNotAvailable')}</p>
  if (loading) return <p className="text-sm text-ink-muted">{tx('loading')}</p>

  if (!state) {
    return (
      <div className="max-w-xl flex flex-col gap-4">
        <h1 className="page-title">{copy.title}</h1>
        <p className="page-subtitle">{copy.lead}</p>
        {error && <p role="alert" className="text-sm rounded px-3 py-2 bg-red-50 text-red-700">{error}</p>}
        <div><button type="button" className={btn} onClick={start}>{tx('startSetup')}</button></div>
        <SetupTasksPanel />
      </div>
    )
  }

  const ready = state.gaps.length === 0 && Object.keys(state.draft).length > 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{copy.title}</h1>
          <p className="page-subtitle">{copy.describe}</p>
        </div>
        <button type="button" className={btn2} onClick={startOver} disabled={sending}>{tx('startOver')}</button>
      </div>

      {error && <p role="alert" className="text-sm rounded px-3 py-2 bg-red-50 text-red-700">{error}</p>}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 card flex flex-col" style={{ minHeight: 480 }}>
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3" style={{ maxHeight: 520 }}>
            {state.messages.length === 0 && <p className="text-sm text-ink-muted">{copy.example}</p>}
            {state.messages.map((m, i) => (
              <div key={i} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${m.role === 'user' ? 'self-end bg-brand-50 text-ink' : 'self-start bg-surface-100 text-ink'}`}>
                {m.content}
              </div>
            ))}
            {sending && <div className="self-start text-xs text-ink-muted">{tx('thinking')}</div>}
            <div ref={endRef} />
          </div>
          <div className="border-t border-surface-200 p-3 flex flex-col gap-2">
            {state.draft?.campuses?.required && !state.draft?.campuses?.mode && !sending && (
              <div className="flex gap-2">
                <button type="button" className={btn2} onClick={() => void send('We operate from one campus.')}>{tx('oneCampus')}</button>
                <button type="button" className={btn2} onClick={() => void send('We operate from multiple campuses.')}>{tx('multipleCampuses')}</button>
              </div>
            )}
            <textarea
              className="w-full border border-surface-200 rounded px-2.5 py-2 text-sm bg-white"
              rows={3}
              maxLength={4000}
              placeholder={tx('typeYourAnswerPressEnter')}
              value={input}
              disabled={sending}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() }
              }}
            />
            <div className="flex items-center gap-2">
              <button type="button" className={btn} disabled={sending || !input.trim()} onClick={() => void send()}>{tx('send')}</button>
              <button type="button" className={btn2} disabled={sending || !ready} onClick={createPlan}>{tx('createPlanForReview')}</button>
              {reviewUrl && <Link href={reviewUrl} className="text-sm text-brand-500 hover:underline">{tx('openThePlanForReview')}</Link>}
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          {isUni ? <UniDraftPanel draft={state.draft} gaps={state.gaps} /> : <DraftPanel draft={state.draft} gaps={state.gaps} />}
          <SetupProgressPanel />
        </div>
      </div>

      <SetupTasksPanel />
    </div>
  )
}
