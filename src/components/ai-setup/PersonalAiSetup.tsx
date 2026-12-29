'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'

type Flow = 'solo_lecturer' | 'student' | 'solo_teacher'
type Msg = { role: 'user' | 'assistant'; content: string }
type Gap = { stage: string; kind: 'missing' | 'conflict'; question: string }
type Item = { stage_key: string; payload: any }
type Session = { id: string; status: string; planId: string | null; planItems: Item[]; messages: Msg[]; draft: any; gaps: Gap[] }

const COPY: Record<Flow, { lead: string; example: string; home: string; order: string[]; titles: Record<string, string> }> = {
  solo_lecturer: {
    lead: 'Tell the assistant about your grading scale, semesters and courses in your own words. It asks for anything missing and prepares a plan for you to review. Nothing is saved until you approve it.',
    example: 'For example: "We use the 5-point scale. Our 2026/2027 session has 2 semesters. The first semester runs from 5 October 2026 to 12 February 2027. I teach MTH101 Calculus I, 3 units, with 30 for CA and 70 for the exam."',
    home: '/solo-lecturer',
    order: ['scale', 'calendar', 'courses'],
    titles: { scale: 'Grading scale', calendar: 'Session and semesters', courses: 'Courses' },
  },
  student: {
    lead: 'Tell the assistant about your grading scale, semesters and courses in your own words. It asks for anything missing and prepares a plan for you to review. Nothing is saved until you approve it.',
    example: 'For example: "My school uses a 5-point scale. My 2025/2026 first semester ran from 22 September 2025 to 30 January 2026. I took MTH101, 3 units, and scored 62."',
    home: '/my-academics',
    order: ['scale', 'policy', 'semesters', 'courses'],
    titles: { scale: 'Grading scale', policy: 'Repeated courses', semesters: 'Semesters', courses: 'Courses and grades' },
  },
  solo_teacher: {
    lead: 'Tell the assistant about your academic calendar, classes, scoring and subjects in your own words. It asks for anything missing and prepares a plan for you to review. Nothing is saved until you approve it.',
    example: 'For example: "Our 2026/2027 session has 3 terms. First term runs from 14 September 2026 to 18 December 2026. I teach JSS 1 with arms A and B. Scores are 40 for CA and 60 for the exam. I teach Mathematics in all my classes."',
    home: '/dashboard',
    order: ['calendar', 'classes', 'assessment', 'subjects'],
    titles: { calendar: 'Session and terms', classes: 'Classes', assessment: 'Scoring template', subjects: 'Subjects' },
  },
}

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

const PATTERN: Record<string, string> = { '30_70': 'CA 30, exam 70', '40_60': 'CA 40, exam 60', '100': 'one score out of 100', none: 'mark split set later' }

function planLines(stage: string, p: any): string[] {
  switch (stage) {
    case 'scale': return [`Scale: ${p.preset}`]
    case 'policy': return [`Rule: ${p.rule}`]
    case 'calendar': return [`${p.session_name} (${p.expected_periods} semester${p.expected_periods === 1 ? '' : 's'})`, ...p.terms.map((t: any) => `${t.name}: ${t.start_date} to ${t.end_date}`)]
    case 'classes': return p.classes.map((c: any) => `${c.name}${c.arms?.length ? ` (arms ${c.arms.join(', ')})` : ' (no arms)'}`)
    case 'assessment': return [p.name, ...p.components.map((c: any) => `${c.name}: ${c.max_score}`)]
    case 'subjects': return p.subjects.map((s: any) => `${s.name}${s.all_classes ? ' (all classes)' : s.classes?.length ? ` (${s.classes.map((c: any) => c.name + (c.arm ? ' ' + c.arm : '')).join(', ')})` : ''}`)
    case 'semesters': return p.semesters.map((s: any) => `${s.session} ${s.name}: ${s.start_date} to ${s.end_date}`)
    case 'courses':
      return p.courses.map((c: any) =>
        `${c.code}${c.title ? ' ' + c.title : ''} (${c.credit_unit} units)${c.term ? `, ${c.term}` : ''}${c.semester ? `, ${c.session} ${c.semester}` : ''}${c.pattern ? `, ${PATTERN[c.pattern] ?? c.pattern}` : ''}${c.score != null ? `, score ${c.score}` : ''}${c.grade ? `, grade ${c.grade}` : ''}`)
    default: return []
  }
}

function draftLines(flow: Flow, d: any): { title: string; rows: string[] }[] {
  const out: { title: string; rows: string[] }[] = []
  if (d.scale?.preset) out.push({ title: 'Grading scale', rows: [String(d.scale.preset)] })
  if (flow === 'solo_teacher') {
    if (d.calendar) out.push({ title: 'Session', rows: [`${d.calendar.session_name ?? 'name not given'}${d.calendar.expected_periods ? ` (${d.calendar.expected_periods} terms)` : ''}`, ...(d.calendar.terms ?? []).map((t: any, i: number) => `${t.name ?? `Term ${i + 1}`}: ${t.start_date ?? '?'} to ${t.end_date ?? '?'}`)] })
    if (d.classes?.length) out.push({ title: 'Classes', rows: d.classes.map((c: any) => c.name) })
    if (d.assessment?.name) out.push({ title: 'Scoring', rows: [d.assessment.name] })
    if (d.subjects?.length) out.push({ title: 'Subjects', rows: d.subjects.map((s: any) => s.name) })
    if (d.skip?.length) out.push({ title: 'Skipped for now', rows: (d.skip as string[]).map((k) => ({ scale: 'Grading scale', policy: 'Repeated-course rule', semesters: 'Semesters', courses: 'Courses', calendar: 'Session and semesters', classes: 'Classes', assessment: 'Scoring template', subjects: 'Subjects' } as Record<string, string>)[k] ?? k) })
    return out
  }
  if (flow === 'solo_lecturer') {
    if (d.calendar) {
      out.push({ title: 'Session', rows: [`${d.calendar.session_name ?? 'name not given'}${d.calendar.expected_periods ? ` (${d.calendar.expected_periods} semesters)` : ''}`, ...(d.calendar.terms ?? []).map((t: any, i: number) => `${t.name ?? `Semester ${i + 1}`}: ${t.start_date ?? '?'} to ${t.end_date ?? '?'}`)] })
    }
    if (d.courses?.length) out.push({ title: 'Courses', rows: d.courses.map((c: any) => `${c.code}${c.title ? ' ' + c.title : ''}`) })
  } else {
    if (d.policy?.rule) out.push({ title: 'Repeated courses', rows: [String(d.policy.rule)] })
    if (d.semesters?.length) out.push({ title: 'Semesters', rows: d.semesters.map((s: any) => `${s.session ?? '?'} ${s.name}: ${s.start_date ?? '?'} to ${s.end_date ?? '?'}`) })
    if (d.courses?.length) out.push({ title: 'Courses', rows: d.courses.map((c: any) => `${c.code}${c.semester ? `, ${c.semester}` : ''}`) })
  }
  if (d.skip?.length) out.push({ title: 'Skipped for now', rows: (d.skip as string[]).map((k) => ({ scale: 'Grading scale', policy: 'Repeated-course rule', semesters: 'Semesters', courses: 'Courses', calendar: 'Session and semesters', classes: 'Classes', assessment: 'Scoring template', subjects: 'Subjects' } as Record<string, string>)[k] ?? k) })
  return out
}

function ResultList({ results, titles }: { results: any[]; titles: Record<string, string> }) {
  return (
    <ul className="text-sm flex flex-col gap-2">
      {results.map((r, i) => {
        const res = r.result ?? {}
        const names = (a: any): string[] => (Array.isArray(a) ? a.map((x) => (typeof x === 'string' ? x : [x?.name, x?.arm].filter(Boolean).join(' '))) : [])
        const created: string[] = names(res.created ?? res.terms_created)
        const skipped: string[] = names(res.skipped ?? res.terms_skipped)
        const errors: string[] = names(res.errors)
        const counts = !created.length && res.created_count ? `added ${res.created_count}. ` : ''
        return (
          <li key={i}>
            <span className="font-medium">{titles[r.stage] ?? r.stage}:</span>{' '}
            {!r.ok ? <span className="text-red-700">{r.error}</span> : (
              <span className="text-ink-muted">
                {counts}{created.length ? `added ${created.join(', ')}. ` : ''}{skipped.length ? `already there: ${skipped.join(', ')}. ` : ''}
                {!created.length && !skipped.length && !errors.length ? 'done.' : ''}
                {errors.length > 0 && <span className="text-red-700">{errors.join(' ')}</span>}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default function PersonalAiSetup({ flow }: { flow: Flow }) {
  const copy = COPY[flow]
  const [loading, setLoading] = useState(true)
  const [disabled, setDisabled] = useState(false)
  const [state, setState] = useState<Session | null>(null)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const [results, setResults] = useState<any[] | null>(null)
  const [done, setDone] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/ai-setup/session', { cache: 'no-store' })
      if (res.status === 404) { setDisabled(true); return }
      const j = await res.json()
      if (!j.ok) { setError(j.error ?? 'Could not load your setup.'); return }
      setState(j.session ? { ...j.session, planItems: j.session.planItems ?? [] } : null)
      setReviewing(Boolean(j.session?.planId) && (j.session?.planItems ?? []).length > 0)
    } catch {
      setError('Could not reach the server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [state?.messages.length])

  async function start() {
    setError(null); setResults(null); setDone(false); setReviewing(false)
    const { j } = await post('/api/ai-setup/session', { action: 'start' })
    if (!j.ok) { setError(j.error ?? 'Could not start a new setup.'); return }
    setState({ ...j.session, planItems: [] })
  }

  async function startOver() {
    if (!state) return
    if (!window.confirm('Close this setup conversation and start a new one? Nothing already applied to your records is affected.')) return
    const { j } = await post('/api/ai-setup/session', { action: 'abandon', sessionId: state.id })
    if (!j.ok) { setError(j.error ?? 'Could not close this setup.'); return }
    await start()
  }

  async function send() {
    const text = input.trim()
    if (!text || busy || !state) return
    setBusy(true); setError(null); setInput('')
    setState((s) => (s ? { ...s, messages: [...s.messages, { role: 'user', content: text }] } : s))
    const { j } = await post('/api/ai-setup/chat', { sessionId: state.id, message: text })
    if (!j.ok) {
      setState((s) => (s ? { ...s, messages: s.messages.slice(0, -1) } : s))
      setInput(text)
      setError(j.error ?? 'Something went wrong.')
    } else {
      setState((s) => (s ? { ...s, messages: [...s.messages, { role: 'assistant', content: j.reply }], draft: j.draft, gaps: j.gaps } : s))
    }
    setBusy(false)
  }

  async function createPlan() {
    if (!state || busy) return
    setBusy(true); setError(null)
    const { j } = await post('/api/ai-setup/chat', { sessionId: state.id, finalize: true })
    if (!j.ok) {
      setError(j.error ?? 'Could not create the plan.')
      if (Array.isArray(j.gaps) && j.gaps.length) setState((s) => (s ? { ...s, gaps: j.gaps } : s))
    } else {
      setState((s) => (s ? { ...s, status: 'plan_ready', planId: j.planId, planItems: j.items ?? [] } : s))
      setReviewing(true)
    }
    setBusy(false)
  }

  async function apply() {
    if (!state?.planId || busy) return
    if (!window.confirm('Approve this plan and apply it to your records now? Nothing existing is deleted or changed.')) return
    setBusy(true); setError(null)
    const { j } = await post('/api/ai-setup/personal/apply', { planId: state.planId })
    setBusy(false)
    if (!j.ok) { setError(j.error ?? 'Could not apply the plan.'); return }
    setResults(j.results ?? [])
    if (j.allOk) setDone(true)
    else setError('One section stopped. Sections already applied were kept. Fix the problem below, go back to the chat, change the answer and create the plan again.')
  }

  if (disabled) return <p className="text-sm text-ink-muted">Setup assistance is not available for your account yet.</p>
  if (loading) return <p className="text-sm text-ink-muted">Loading...</p>

  if (done) {
    return (
      <div className="max-w-xl flex flex-col gap-3">
        <h1 className="page-title">Your setup has been applied</h1>
        {results && <ResultList results={results} titles={copy.titles} />}
        <Link href={copy.home} className="btn-primary btn-sm btn w-fit">Go to my dashboard</Link>
      </div>
    )
  }

  if (!state) {
    return (
      <div className="max-w-xl flex flex-col gap-4">
        <h1 className="page-title">Set up with AI</h1>
        <p className="page-subtitle">{copy.lead}</p>
        {error && <p role="alert" className="text-sm rounded px-3 py-2 bg-red-50 text-red-700">{error}</p>}
        <div><button type="button" className={btn} onClick={start}>Start setup</button></div>
      </div>
    )
  }

  if (reviewing && state.planItems.length > 0) {
    const items = copy.order.map((k) => state.planItems.find((i) => i.stage_key === k)).filter(Boolean) as Item[]
    return (
      <div className="max-w-3xl flex flex-col gap-4">
        <h1 className="page-title">Review your setup</h1>
        <p className="page-subtitle">Check each section. Nothing is saved until you press Approve and apply. Anything that already exists is skipped.</p>
        {error && <p role="alert" className="text-sm rounded px-3 py-2 bg-red-50 text-red-700">{error}</p>}
        <ol className="flex flex-col gap-3">
          {items.map((it, i) => (
            <li key={it.stage_key} className="card p-5 flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink">{i + 1}. {copy.titles[it.stage_key] ?? it.stage_key}</h2>
              <ul className="text-sm text-ink-muted list-disc list-inside">
                {planLines(it.stage_key, it.payload).map((l, k) => <li key={k}>{l}</li>)}
              </ul>
            </li>
          ))}
        </ol>
        {results && <div className="card p-5"><h2 className="text-sm font-semibold text-ink mb-2">What happened</h2><ResultList results={results} titles={copy.titles} /></div>}
        <div className="flex items-center gap-3">
          <button type="button" className={btn} disabled={busy} onClick={apply}>{busy ? 'Applying...' : 'Approve and apply'}</button>
          <button type="button" className={btn2} disabled={busy} onClick={() => { setReviewing(false); setResults(null); setError(null) }}>Change something</button>
        </div>
      </div>
    )
  }

  const ready = state.gaps.length === 0 && Object.keys(state.draft ?? {}).length > 0
  const summary = draftLines(flow, state.draft ?? {})

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Set up with AI</h1>
          <p className="page-subtitle">Describe your setup. Do not enter passwords or keys, or other people's details. Nothing is saved until you approve the plan.</p>
        </div>
        <button type="button" className={btn2} onClick={startOver} disabled={busy}>Start over</button>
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
            {busy && <div className="self-start text-xs text-ink-muted">Thinking...</div>}
            <div ref={endRef} />
          </div>
          <div className="border-t border-surface-200 p-3 flex flex-col gap-2">
            <textarea
              className="w-full border border-surface-200 rounded px-2.5 py-2 text-sm bg-white"
              rows={3}
              maxLength={4000}
              placeholder="Type your answer. Press Enter to send, Shift+Enter for a new line."
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }}
            />
            <div className="flex items-center gap-2">
              <button type="button" className={btn} disabled={busy || !input.trim()} onClick={send}>Send</button>
              <button type="button" className={btn2} disabled={busy || !ready} onClick={createPlan}>Create plan for review</button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 text-sm">
          <div className="card p-4 flex flex-col gap-3">
            <h2 className="font-semibold text-ink">What I have so far</h2>
            {summary.length === 0 && <p className="text-ink-muted text-xs">Nothing recorded yet.</p>}
            {summary.map((s) => (
              <div key={s.title}>
                <p className="font-medium">{s.title}</p>
                {s.rows.map((r, i) => <p key={i} className="text-xs text-ink-muted">{r}</p>)}
              </div>
            ))}
          </div>
          <div className="card p-4 flex flex-col gap-2">
            <h2 className="font-semibold text-ink">Still needed</h2>
            {state.gaps.length === 0 ? (
              <p className="text-xs text-green-700">Nothing is missing. You can create the plan for review.</p>
            ) : (
              state.gaps.map((g, i) => (
                <p key={i} className={`text-xs ${g.kind === 'conflict' ? 'text-amber-700' : 'text-ink-muted'}`}>{g.kind === 'conflict' ? 'Check: ' : ''}{g.question}</p>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
