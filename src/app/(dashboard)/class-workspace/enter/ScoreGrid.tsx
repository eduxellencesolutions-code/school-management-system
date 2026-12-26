'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { saveManualScores } from '../actions'
import { DEFAULT_BANDS, gradeFor } from '@/lib/classTeacher/subjectFile'

type Def = { name: string; max: number }
type Learner = { id: string; admission: string; name: string }
type Vals = Record<string, Record<string, string>>
type Info = { entered: number; students: number; status: string } | null

const NUM = /^\d+(\.\d+)?$/
const ord = (n: number) => { const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }
const r2 = (n: number) => String(Number(n.toFixed(2)))
const errText = (res: Record<string, any>) =>
  res.error === 'invalid_score' ? `A score in "${res.component ?? 'a column'}" is outside its allowed range.`
  : res.message ? String(res.message) : 'Could not save. Your scores are kept on this device and will be retried.'

export default function ScoreGrid({ ctSubjectId, defs, learners, initial, backHref }: {
  ctSubjectId: string; defs: Def[]; learners: Learner[]; initial: Record<string, Record<string, number>>; backHref: string
}) {
  const storeKey = 'ctm:' + ctSubjectId
  const [vals, setVals] = useState<Vals>(() => {
    const v: Vals = {}
    for (const l of learners) {
      v[l.id] = {}
      for (const d of defs) { const x = initial[l.id]?.[d.name]; v[l.id][d.name] = x === undefined || x === null ? '' : String(x) }
    }
    return v
  })
  const [state, setState] = useState<'saved' | 'saving' | 'pending' | 'error'>('saved')
  const [msg, setMsg] = useState('')
  const [info, setInfo] = useState<Info>(null)
  const dirty = useRef<Set<string>>(new Set())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const valsRef = useRef<Vals>(vals)
  const savingRef = useRef(false)
  const flushRef = useRef<() => Promise<void>>(async () => {})

  const persist = () => {
    try {
      const o: Vals = {}
      dirty.current.forEach(id => { o[id] = valsRef.current[id] })
      if (Object.keys(o).length) localStorage.setItem(storeKey, JSON.stringify(o)); else localStorage.removeItem(storeKey)
    } catch { /* storage unavailable */ }
  }
  const schedule = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void flushRef.current() }, 800)
  }

  flushRef.current = async () => {
    if (savingRef.current || dirty.current.size === 0) return
    const rows: { learner_id: string; components: Record<string, number | null> }[] = []
    for (const id of Array.from(dirty.current)) {
      const cur = valsRef.current[id]
      const comps: Record<string, number | null> = {}
      let ok = true
      for (const d of defs) {
        const s = cur?.[d.name] ?? ''
        if (s === '') comps[d.name] = null
        else if (!NUM.test(s) || Number(s) > d.max) ok = false
        else comps[d.name] = Number(s)
      }
      if (ok) rows.push({ learner_id: id, components: comps })
    }
    if (rows.length === 0) { setState('error'); setMsg('Fix the red scores so they can be saved.'); return }
    savingRef.current = true
    setState('saving')
    rows.forEach(r => dirty.current.delete(r.learner_id))
    let good = false
    try {
      const res = await saveManualScores({ ctSubjectId, components: defs, rows })
      if (res.ok) {
        good = true
        setInfo({ entered: Number(res.entered), students: Number(res.students), status: String(res.status) })
        setMsg('')
        setState(dirty.current.size > 0 ? 'pending' : 'saved')
      } else {
        rows.forEach(r => dirty.current.add(r.learner_id))
        setState('error'); setMsg(errText(res))
      }
    } catch {
      rows.forEach(r => dirty.current.add(r.learner_id))
      setState('error'); setMsg('No connection. Your scores are kept on this device and will be saved when the connection returns.')
    }
    savingRef.current = false
    persist()
    if (good && dirty.current.size > 0) schedule()
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeKey)
      if (raw) {
        const o = JSON.parse(raw) as Vals
        const ids = Object.keys(o).filter(id => valsRef.current[id])
        if (ids.length) {
          const next = { ...valsRef.current }
          for (const id of ids) { next[id] = { ...next[id], ...o[id] }; dirty.current.add(id) }
          valsRef.current = next
          setVals(next); setState('pending'); schedule()
        }
      }
    } catch { /* ignore */ }
    const iv = setInterval(() => { void flushRef.current() }, 15000)
    const on = () => { void flushRef.current() }
    window.addEventListener('online', on)
    return () => { clearInterval(iv); window.removeEventListener('online', on) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function change(lid: string, name: string, raw: string) {
    const s = raw.replace(',', '.').replace(/[^0-9.]/g, '')
    const next = { ...valsRef.current, [lid]: { ...valsRef.current[lid], [name]: s } }
    valsRef.current = next
    setVals(next)
    dirty.current.add(lid)
    persist()
    setState('pending')
    schedule()
  }

  const maxTotal = defs.reduce((a, d) => a + d.max, 0)
  const calc = useMemo(() => {
    const out: Record<string, { total: number | null; bad: boolean }> = {}
    for (const l of learners) {
      let t = 0, any = false, bad = false
      for (const d of defs) {
        const s = vals[l.id]?.[d.name] ?? ''
        if (s === '') continue
        if (!NUM.test(s) || Number(s) > d.max) { bad = true; continue }
        t += Number(s); any = true
      }
      out[l.id] = { total: any ? t : null, bad }
    }
    return out
  }, [vals, learners, defs])
  const totals = learners.map(l => calc[l.id].total).filter((x): x is number => x !== null)
  const entered = totals.length
  const bads = learners.filter(l => calc[l.id].bad).length
  const position = (id: string) => { const t = calc[id].total; return t === null ? '' : ord(1 + totals.filter(x => x > t).length) }
  const avg = entered ? totals.reduce((a, b) => a + b, 0) / entered : null
  const label = state === 'saving' ? 'Saving...' : state === 'pending' ? 'Waiting to save...' : state === 'error' ? 'Not saved yet' : 'All changes saved'
  const labelCls = state === 'error' ? 'text-red-700' : state === 'saved' ? 'text-green-700' : 'text-amber-700'
  const cell = 'px-2 py-1.5 text-center'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className={`font-medium ${labelCls}`}>{label}</span>
        <span className="text-ink-muted">{entered} of {learners.length} students entered{avg !== null ? ` \u00b7 class average ${r2(avg)} / ${maxTotal}` : ''}</span>
      </div>
      {msg && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
      {bads > 0 && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{bads} student(s) have a score above the allowed maximum. Fix the red boxes so they can be saved.</p>}
      {info?.status === 'active' && state === 'saved' && (
        <p className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          Every student has a score, so this subject is ready for the broadsheet. <Link href={backHref} className="underline">Back to the workspace</Link>
        </p>
      )}
      {learners.length === 0 ? (
        <p className="text-sm text-ink-muted">This class has no active students yet.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-200 text-xs text-ink-muted">
                <th className="px-2 py-2 text-left">#</th>
                <th className="px-2 py-2 text-left">Student</th>
                {defs.map(d => <th key={d.name} className="px-2 py-2 text-center">{d.name}<br /><span className="font-normal">/{r2(d.max)}</span></th>)}
                <th className="px-2 py-2 text-center">Total<br /><span className="font-normal">/{r2(maxTotal)}</span></th>
                <th className="px-2 py-2 text-center">Grade</th>
                <th className="px-2 py-2 text-center">Position</th>
              </tr>
            </thead>
            <tbody>
              {learners.map((l, ri) => {
                const t = calc[l.id].total
                const g = t === null || maxTotal <= 0 ? '' : gradeFor(DEFAULT_BANDS, Math.round((t / maxTotal) * 100)).grade
                return (
                  <tr key={l.id} className="border-b border-surface-100">
                    <td className="px-2 py-1.5 text-ink-muted">{ri + 1}</td>
                    <td className="px-2 py-1.5"><span className="font-medium text-ink">{l.name}</span>{l.admission ? <span className="block text-xs text-ink-muted">{l.admission}</span> : null}</td>
                    {defs.map((d, ci) => {
                      const s = vals[l.id]?.[d.name] ?? ''
                      const bad = s !== '' && (!NUM.test(s) || Number(s) > d.max)
                      return (
                        <td key={d.name} className={cell}>
                          <input
                            type="text" inputMode="decimal" autoComplete="off" aria-label={`${l.name} ${d.name}`}
                            data-cell={`${ri}-${ci}`} value={s}
                            onChange={e => change(l.id, d.name, e.target.value)}
                            onBlur={() => { void flushRef.current() }}
                            onFocus={e => e.target.select()}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const n = document.querySelector<HTMLInputElement>(`[data-cell="${ri + 1}-${ci}"]`); n?.focus() } }}
                            className={`w-16 rounded border px-1 py-2 text-center text-base ${bad ? 'border-red-400 bg-red-50' : 'border-surface-200'}`}
                          />
                        </td>
                      )
                    })}
                    <td className={`${cell} font-mono font-semibold`}>{t === null ? '' : r2(t)}</td>
                    <td className={`${cell} font-semibold`}>{g}</td>
                    <td className={cell}>{position(l.id)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}