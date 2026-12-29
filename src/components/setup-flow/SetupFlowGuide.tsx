'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

type Step = { key: string; title: string; why: string; route: string; routes: string[]; required: boolean; skippable: boolean; done: boolean; skipped: boolean; detail: string | null; group: 'essential' | 'optional' | 'feature'; skippedLabel: string | null; collection: boolean; area?: string }
type State = { applicable: boolean; flow: string | null; label: string; steps: Step[]; next: Step | null; position: number; total: number; doneCount: number; percent: number; essentialsDone: boolean; complete: boolean; home: string; areas?: { key: string; label: string; done: number; total: number; percent: number }[] }
type Notice = { tone: 'ok' | 'info'; text: string; cancellable?: boolean; go?: { label: string; route: string }; choices?: { label: string; route: string }[] }

declare global {
  interface Window { __setupFlowPatched?: boolean }
}

const HIDE_ON = ['/setup-guide', '/getting-started', '/setup/next']

function inScope(path: string, routes: string[]): boolean {
  return routes.some((r) => path === r || path.startsWith(r + '/'))
}

function statusLabel(s: Step, ui: (k: string, fb: string) => string): string {
  if (s.done) return ui('statusDone', 'Completed')
  if (s.skipped) return s.skippedLabel ?? ui('statusSkipped', 'Skipped for now')
  if (s.group === 'essential') return ui('statusRequired', 'Required')
  if (s.group === 'feature') return ui('statusFeature', 'Optional - needed only if you use this feature')
  return ui('statusOptional', 'Optional')
}

function isSaveRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  const req = typeof Request !== 'undefined' && input instanceof Request ? input : null
  const method = String(init?.method ?? req?.method ?? 'GET').toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : req?.url ?? ''
  if (url.includes('/api/setup-flow')) return false
  const headers = new Headers(init?.headers ?? req?.headers ?? undefined)
  if (headers.has('next-action')) return true
  if (url.includes('/storage/v1/')) return true
  const i = url.indexOf('/rest/v1/')
  if (i === -1) return false
  const rest = url.slice(i + 9)
  if (rest.startsWith('rpc/')) {
    const name = rest.slice(4).split('?')[0]
    return !/^(get_|list_|search_|is_|has_|check_|can_|mark_onboarding|dismiss_onboarding)/.test(name)
  }
  return true
}

if (typeof window !== 'undefined' && !window.__setupFlowPatched) {
  window.__setupFlowPatched = true
  const original = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const res = await original(input, init)
    try {
      if ((res.ok || res.status === 303) && isSaveRequest(input, init)) window.dispatchEvent(new Event('setupflow:save'))
    } catch {}
    return res
  }
}

export default function SetupFlowGuide() {
  const router = useRouter()
  let tt: any = null
  try { tt = useTranslations() } catch { tt = null }
  const ui = (k: string, fb: string, v?: Record<string, string | number>): string => {
    try { if (tt && tt.has && tt.has('setupFlow.ui.' + k)) return String(tt('setupFlow.ui.' + k, v)) } catch {}
    return v ? fb.replace(/\{(\w+)\}/g, (_m: string, n: string) => String(v[n] ?? '')) : fb
  }
  const uiRef = useRef(ui)
  uiRef.current = ui
  const pathname = usePathname() ?? ''
  const [state, setState] = useState<State | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [minimised, setMinimised] = useState(false)
  const [busy, setBusy] = useState(false)
  const stateRef = useRef<State | null>(null)
  const pathRef = useRef(pathname)
  const lastPathRef = useRef(pathname)
  const moveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const checkTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const go = useCallback((route: string) => {
    if (route === pathRef.current) router.refresh()
    else router.push(route)
  }, [router])

  const advance = useCallback((target: Step, text: string) => {
    setNotice({ tone: 'ok', text, cancellable: true })
    if (moveTimer.current) clearTimeout(moveTimer.current)
    moveTimer.current = setTimeout(() => { setNotice(null); go(target.route) }, 1500)
  }, [go])

  const check = useCallback(async (reason: 'load' | 'save' | 'route' | 'manual') => {
    let after: State
    try {
      const res = await fetch('/api/setup-flow', { cache: 'no-store' })
      if (!res.ok) return
      after = await res.json()
    } catch { return }
    const before = stateRef.current
    stateRef.current = after
    setState(after)
    if (!before || !before.applicable || !after.applicable || !before.next) return
    const prev = before.next
    const here = inScope(pathRef.current, prev.routes) || inScope(lastPathRef.current, prev.routes)
    if (!here) return
    const now = after.steps.find((s) => s.key === prev.key)
    if (now && (now.done || now.skipped)) {
      if (now.collection && now.done && reason !== 'manual' && after.next) {
        if (moveTimer.current) clearTimeout(moveTimer.current)
        setNotice({ tone: 'ok', text: uiRef.current('savedMore', 'Saved. You can add more here, or move on.'), choices: [{ label: uiRef.current('addAnother', 'Add another'), route: now.route }, { label: uiRef.current('continueTo', 'Continue to: {title}', { title: after.next.title }), route: after.next.route }] })
      } else if (after.next && after.next.required) advance(after.next, uiRef.current('savedNext', 'Saved. Next: {title}', { title: after.next.title }))
      else if (after.next) setNotice({ tone: 'ok', text: uiRef.current('savedOptional', 'Saved. Your required setup is complete. Optional next: {title}', { title: after.next.title }) })
      else setNotice({ tone: 'ok', text: uiRef.current('savedComplete', 'Saved. Your setup is complete.') })
      return
    }
    if (after.next && after.next.key === prev.key && after.next.route !== prev.route && !inScope(pathRef.current, [after.next.route])) {
      advance(after.next, uiRef.current('savedNextPart', 'Saved. Next part of this step: {detail}', { detail: after.next.detail ?? after.next.title }))
      return
    }
    if (reason === 'manual' && now && !now.done) {
      const idx = after.steps.findIndex((s) => s.key === now.key)
      const alt = now.skippable ? after.steps.find((s, i) => i > idx && !s.done && !s.skipped && s.required) : undefined
      setNotice({ tone: 'info', text: uiRef.current('notFinished', 'Not finished yet: {detail}', { detail: now.detail ?? uiRef.current('stepNeedsMore', 'this step still needs more.') }), go: now.route ? { label: uiRef.current('openStep', 'Open this step: {title}', { title: now.title }), route: now.route } : alt ? { label: uiRef.current('continueTo', 'Continue to: {title}', { title: alt.title }), route: alt.route } : undefined })
      if (moveTimer.current) clearTimeout(moveTimer.current)
      moveTimer.current = setTimeout(() => setNotice(null), alt ? 20000 : 8000)
    }
  }, [advance])

  const later = useCallback((reason: 'save' | 'route', ms: number) => {
    if (checkTimer.current) clearTimeout(checkTimer.current)
    checkTimer.current = setTimeout(() => { void check(reason) }, ms)
  }, [check])

  useEffect(() => {
    try { setMinimised(sessionStorage.getItem('setupflow:min') === '1') } catch {}
    void check('load')
    const onSave = () => later('save', 900)
    window.addEventListener('setupflow:save', onSave)
    return () => {
      window.removeEventListener('setupflow:save', onSave)
      if (moveTimer.current) clearTimeout(moveTimer.current)
      if (checkTimer.current) clearTimeout(checkTimer.current)
    }
  }, [check, later])

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const s = stateRef.current
      if (!s || !s.applicable || !s.next) return
      if (!inScope(pathRef.current, s.next.routes)) return
      void check('route')
    }, 5000)
    const onVisible = () => { if (document.visibilityState === 'visible') later('route', 300) }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible) }
  }, [check, later])

  useEffect(() => {
    if (pathRef.current !== pathname) {
      lastPathRef.current = pathRef.current
      pathRef.current = pathname
      later('route', 600)
      setNotice((n) => (n && n.choices ? null : n))
    }
  }, [pathname, later])

  async function act(action: 'skip' | 'dismiss', stepKey?: string) {
    setBusy(true)
    try {
      const res = await fetch('/api/setup-flow', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, stepKey }) })
      const json = await res.json()
      if (!res.ok) { setNotice({ tone: 'info', text: json?.error ?? uiRef.current('couldNotSave', 'Could not save that.') }); return }
      stateRef.current = json
      setState(json)
      if (action === 'skip' && json.next && json.next.required) go(json.next.route)
    } finally { setBusy(false) }
  }

  async function confirmReviewed(stepKey: string) {
    setBusy(true)
    try {
      const res = await fetch('/api/setup-flow', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'confirm', stepKey }) })
      const json = await res.json()
      if (!res.ok) { setNotice({ tone: 'info', text: json?.error ?? uiRef.current('couldNotSave', 'Could not save that.') }); return }
      stateRef.current = json
      setState(json)
    } finally { setBusy(false) }
  }

  function toggleMin(v: boolean) {
    setMinimised(v)
    try { sessionStorage.setItem('setupflow:min', v ? '1' : '0') } catch {}
  }

  if (HIDE_ON.some((p) => pathname === p || pathname.startsWith(p + '/'))) return null
  if (!state || !state.applicable || !state.next) return null
  const next = state.next
  const here = inScope(pathname, next.routes)
  const optionalPhase = state.essentialsDone

  if (minimised) {
    return (
      <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 print:hidden">
        <span>{ui('minimisedLine', '{label}: {percent}% complete. {kind}: {title}', { label: state.label, percent: state.percent, kind: optionalPhase ? ui('optional', 'Optional') : ui('next', 'Next'), title: next.title })}</span>
        <button type="button" onClick={() => toggleMin(false)} className="font-medium underline">{ui('showGuide', 'Show guide')}</button>
      </div>
    )
  }

  return (
    <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 print:hidden" role="region" aria-label={ui('guideLabel', 'Setup guide')}>
      {notice && (
        <div className={'mb-3 flex items-center justify-between gap-3 rounded border px-3 py-2 text-sm ' + (notice.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-900' : 'border-amber-200 bg-amber-50 text-amber-900')}>
          <span>{notice.text}</span>
          {notice.choices && notice.choices.map((c) => (<button key={c.label} type="button" onClick={() => { setNotice(null); go(c.route) }} className="whitespace-nowrap text-xs font-medium underline">{c.label}</button>))}
          {notice.go && <Link href={notice.go.route} className="whitespace-nowrap text-xs font-medium underline">{notice.go.label}</Link>}
          {notice.cancellable && (
            <button type="button" className="text-xs font-medium underline" onClick={() => { if (moveTimer.current) clearTimeout(moveTimer.current); setNotice(null) }}>{ui('stayHere', 'Stay here')}</button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-blue-700">{ui('headline', '{label} - {percent}% complete', { label: state.label, percent: state.percent })}</p>
          <p className="mt-0.5 text-sm font-semibold text-blue-900">
            {optionalPhase ? ui('optionalPrefix', 'Optional:') + ' ' : ui('stepOf', 'Step {n} of {total}:', { n: state.position, total: state.total }) + ' '}{next.title}
          </p>
          <p className="mt-0.5 text-xs text-blue-800">
            {here ? ui('finishHere', 'Finish this step and save. We will take you to the next one automatically.') : next.why}
          </p>
          {here && next.detail && <p className="mt-0.5 text-xs text-blue-700">{ui('stillNeeded', 'Still needed:')} {next.detail}</p>}
          <div className="mt-2 h-1.5 w-full max-w-md rounded bg-blue-100"><div className="h-1.5 rounded bg-blue-600" style={{ width: state.percent + '%' }} /></div>
          <details className="mt-3 text-xs text-blue-900">
            <summary className="cursor-pointer font-medium">{ui('seeAll', 'See all steps')}</summary>
            {state.areas && state.areas.length > 0 && (
              <div className="mt-2 space-y-1">
                {state.areas.map((a) => (
                  <div key={a.key}>
                    <div className="flex justify-between"><span>{a.label}</span><span>{a.done}/{a.total}</span></div>
                    <div className="h-1 w-full rounded bg-blue-100"><div className="h-1 rounded bg-blue-600" style={{ width: a.percent + '%' }} /></div>
                  </div>
                ))}
              </div>
            )}
            {(['essential', 'optional', 'feature'] as const).map((g) => {
              const items = state.steps.filter((s) => s.group === g)
              if (items.length === 0) return null
              return (
                <div key={g} className="mt-2">
                  <p className="font-semibold">{g === 'essential' ? ui('groupEssential', 'Essential setup') : g === 'optional' ? ui('groupOptional', 'Optional setup') : ui('groupFeature', 'Needed only when you use the feature')}</p>
                  <ul className="mt-1 space-y-0.5">
                    {items.map((s) => (
                      <li key={s.key} className="flex justify-between gap-3"><Link href={s.route} className="underline">{s.title}</Link><span className="whitespace-nowrap">{statusLabel(s, ui)}</span></li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </details>
        </div>
        <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
          {here && (
            <button type="button" onClick={() => void check('manual')} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">{ui('saveContinue', 'I have saved - continue')}</button>
          )}
          {!here && (
            <Link href={next.route} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">{optionalPhase ? ui('open', 'Open') : ui('continueSetup', 'Continue setup')}</Link>
          )}
          {(() => {
            const aiHref = ({ k12: '/settings/ai-setup', university: '/settings/ai-setup', solo_teacher: '/settings/ai-setup/solo', solo_lecturer: '/solo-lecturer/ai-setup', student: '/my-academics/ai-setup' } as Record<string, string>)[state.flow ?? '']
            return aiHref ? <Link href={aiHref} className="rounded-md border border-blue-300 bg-white px-3 py-1.5 text-sm font-medium text-blue-800 hover:bg-blue-100">{ui('aiSetup', 'Set up with AI')}</Link> : null
          })()}
          {['roles', 'addons', 'wallet'].includes(next.key) && (
            <button type="button" disabled={busy} onClick={() => void confirmReviewed(next.key)} className="rounded-md border border-blue-300 px-3 py-1.5 text-sm text-blue-800 hover:bg-blue-100 disabled:opacity-60">{ui('markReviewed', 'Mark as reviewed')}</button>
          )}
          {next.skippable && (
            <button type="button" disabled={busy} onClick={() => void act('skip', next.key)} className="rounded-md border border-blue-300 px-3 py-1.5 text-sm text-blue-800 hover:bg-blue-100 disabled:opacity-60">{ui('doLater', 'Do this later')}</button>
          )}
          {optionalPhase && (
            <button type="button" disabled={busy} onClick={() => void act('dismiss')} className="rounded-md border border-blue-300 px-3 py-1.5 text-sm text-blue-800 hover:bg-blue-100 disabled:opacity-60">{ui('hide', 'Hide guide')}</button>
          )}
          <button type="button" onClick={() => toggleMin(true)} className="text-xs text-blue-600 underline">{ui('minimise', 'Minimise')}</button>
        </div>
      </div>
    </div>
  )
}
