'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveScoreCellAction } from '@/app/solo-lecturer/score-actions'

type Comp = { id: string; name: string; max_score: number; weight: number }
type Student = { enrollment_id: string; matric_no: string; name: string; scores: Record<string, number>; total: any; grade: any }
type Status = 'saved_locally' | 'saving' | 'synced' | 'pending' | 'failed'
type Draft = { e: string; c: string; v: string }

const LABEL: Record<Status, string> = { saved_locally: 'Saved on this device only', saving: 'Saving to the server', synced: 'Synchronised', pending: 'Pending synchronisation', failed: 'Synchronisation failed' }

export default function ScoreGrid({ courseId, comps, students }: { courseId: string; comps: Comp[]; students: Student[] }) {
  const router = useRouter()
  const storeKey = `edx-score-drafts:${courseId}`
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {}
    for (const s of students) for (const cp of comps) { const x = s.scores?.[cp.id]; v[`${s.enrollment_id}__${cp.id}`] = x != null ? String(x) : '' }
    return v
  })
  const [status, setStatus] = useState<Record<string, Status>>({})
  const [messages, setMessages] = useState<Record<string, string>>({})
  const [online, setOnline] = useState(true)
  const drafts = useRef<Record<string, Draft>>({})
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const versions = useRef<Record<string, number>>({})
  const inflight = useRef<Set<string>>(new Set())
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const persist = useCallback(() => {
    try { localStorage.setItem(storeKey, JSON.stringify(drafts.current)) } catch { /* storage unavailable */ }
  }, [storeKey])

  const queueRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current)
    refreshTimer.current = setTimeout(() => { if (Object.keys(drafts.current).length === 0) router.refresh() }, 800)
  }, [router])

  const sync = useCallback(async (key: string) => {
    const d = drafts.current[key]
    if (!d || inflight.current.has(key)) return
    const version = versions.current[key] ?? 0
    inflight.current.add(key)
    setStatus(s => ({ ...s, [key]: 'saving' }))
    try {
      const res = await saveScoreCellAction({ courseId, enrollmentId: d.e, componentId: d.c, value: d.v })
      inflight.current.delete(key)
      if ((versions.current[key] ?? 0) !== version) { void sync(key); return }
      if (res.ok) {
        delete drafts.current[key]; persist()
        setStatus(s => ({ ...s, [key]: 'synced' }))
        setMessages(m => { const n = { ...m }; delete n[key]; return n })
        queueRefresh()
      } else {
        delete drafts.current[key]; persist()
        setStatus(s => ({ ...s, [key]: 'failed' }))
        setMessages(m => ({ ...m, [key]: res.message ?? 'The server did not accept this score.' }))
      }
    } catch {
      inflight.current.delete(key)
      setStatus(s => ({ ...s, [key]: 'pending' }))
    }
  }, [courseId, persist, queueRefresh])

  const flush = useCallback(() => { Object.keys(drafts.current).forEach(k => { void sync(k) }) }, [sync])

  useEffect(() => {
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine)
    try {
      const raw = localStorage.getItem(storeKey)
      if (raw) {
        const saved = JSON.parse(raw) as Record<string, Draft>
        drafts.current = saved
        setValues(v => { const n = { ...v }; for (const [k, d] of Object.entries(saved)) n[k] = d.v; return n })
        setStatus(s => { const n = { ...s }; for (const k of Object.keys(saved)) n[k] = 'pending'; return n })
        if (Object.keys(saved).length > 0 && navigator.onLine) setTimeout(flush, 300)
      }
    } catch { /* ignore a damaged draft store */ }
    const on = () => { setOnline(true); flush() }
    const off = () => setOnline(false)
    const warn = (e: BeforeUnloadEvent) => { if (Object.keys(drafts.current).length > 0) { e.preventDefault(); e.returnValue = '' } }
    const tick = setInterval(() => { if (navigator.onLine && Object.keys(drafts.current).length > 0) flush() }, 20000)
    window.addEventListener('online', on); window.addEventListener('offline', off); window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); window.removeEventListener('beforeunload', warn); clearInterval(tick) }
  }, [storeKey, flush])

  function onChange(key: string, e: string, c: string, value: string) {
    setValues(v => ({ ...v, [key]: value }))
    versions.current[key] = (versions.current[key] ?? 0) + 1
    drafts.current[key] = { e, c, v: value }
    persist()
    setStatus(s => ({ ...s, [key]: 'saved_locally' }))
    setMessages(m => { const n = { ...m }; delete n[key]; return n })
    if (timers.current[key]) clearTimeout(timers.current[key])
    timers.current[key] = setTimeout(() => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) { setStatus(s => ({ ...s, [key]: 'pending' })); return }
      void sync(key)
    }, 700)
  }

  const counts = Object.values(status).reduce<Record<Status, number>>((a, x) => { a[x] += 1; return a }, { saved_locally: 0, saving: 0, synced: 0, pending: 0, failed: 0 })
  const notOnServer = counts.saved_locally + counts.pending + counts.saving
  const tone = (k: string) => status[k] === 'failed' ? 'border-red-500' : status[k] === 'synced' ? 'border-green-400' : status[k] === 'pending' || status[k] === 'saved_locally' ? 'border-amber-400' : ''

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs" aria-live="polite">
        {counts.failed > 0 && <span className="text-red-600">{counts.failed} score(s) were rejected by the server. Fix the boxes outlined in red. </span>}
        {!online && <span className="text-amber-700">You are offline. Scores you type are kept on this device and are not on the server yet. </span>}
        {notOnServer > 0 ? <span className="text-amber-700">{notOnServer} score(s) are not on the server yet; they will synchronise automatically when you are online. Keep this page open or return to it on this device.</span>
          : counts.failed === 0 && <span className="text-ink-faint">All scores are on the server. Changes save automatically.</span>}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-ink-muted border-b border-surface-100">
            <th className="py-2 pr-3">Matric</th><th className="pr-3">Name</th>
            {comps.map(cp => <th key={cp.id} className="pr-3">{cp.name}<span className="block text-[10px] font-normal text-ink-faint">max {cp.max_score}, weight {cp.weight}</span></th>)}
            <th className="pr-3">Total</th><th className="pr-3">Grade</th><th>Points</th>
          </tr></thead>
          <tbody>
            {students.map(s => (
              <tr key={s.enrollment_id} className="border-b border-surface-50 align-top">
                <td className="py-1.5 pr-3 whitespace-nowrap">{s.matric_no}</td><td className="pr-3 whitespace-nowrap">{s.name}</td>
                {comps.map(cp => {
                  const key = `${s.enrollment_id}__${cp.id}`
                  return (
                    <td key={cp.id} className="pr-3">
                      <input type="number" step="0.01" min={0} max={cp.max_score} value={values[key] ?? ''} onChange={e => onChange(key, s.enrollment_id, cp.id, e.target.value)}
                        title={status[key] ? LABEL[status[key]] : undefined} className={`input input-sm w-20 ${tone(key)}`} />
                      {status[key] && status[key] !== 'synced' && <span className={`block text-[10px] max-w-[8rem] ${status[key] === 'failed' ? 'text-red-600' : 'text-amber-700'}`}>{status[key] === 'failed' ? (messages[key] ?? LABEL.failed) : LABEL[status[key]]}</span>}
                    </td>
                  )
                })}
                <td className="pr-3">{s.total?.total != null ? Number(s.total.total).toLocaleString('en-NG', { maximumFractionDigits: 2 }) : '-'}{s.total?.total != null && s.total?.complete === false ? <span className="text-[10px] text-amber-700"> partial</span> : null}</td>
                <td className="pr-3 font-medium">{s.grade?.letter ?? '-'}</td><td>{s.grade?.points != null ? s.grade.points : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}