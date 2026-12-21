'use client'
// FILE: src/app/(dashboard)/settings/grading-simulator/page.tsx
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

type Row = Record<string, any>
type Line = { course: string; cu: string; score: string; term: 1 | 2 }
const SAMPLE: Line[] = [
  { course: 'FIC 101', cu: '3', score: '72', term: 1 }, { course: 'FIC 102', cu: '2', score: '58', term: 1 },
  { course: 'FIC 103', cu: '3', score: '45', term: 1 }, { course: 'FIC 104', cu: '2', score: '91', term: 1 },
  { course: 'FIC 201', cu: '3', score: '66', term: 2 }, { course: 'FIC 202', cu: '3', score: '39', term: 2 },
  { course: 'FIC 203', cu: '2', score: '80', term: 2 }, { course: 'FIC 204', cu: '2', score: '53', term: 2 },
]
const field = 'border border-surface-200 rounded px-2 py-1.5 text-sm bg-white w-full'

export default function GradingSimulatorPage() {
  const [supabase] = useState(() => createClient())
  const [scales, setScales] = useState<Row[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [scaleId, setScaleId] = useState('')
  const [lines, setLines] = useState<Line[]>(SAMPLE)

  useEffect(() => {
    supabase.rpc('get_grading_simulator_setup').then(({ data, error }) => {
      if (error) { setErr(error.message); return }
      const s = (data?.scales ?? []) as Row[]
      setScales(s)
      setScaleId((s.find((x) => x.is_active) ?? s[0])?.id ?? '')
    })
  }, [supabase])

  const scale = scales?.find((s) => s.id === scaleId)
  const supported = !!scale && scale.aggregation_method !== 'weighted_mean' && (scale.boundaries ?? []).length > 0

  const calc = useMemo(() => {
    if (!supported) return null
    const b = scale!.boundaries as Row[]
    const grade = (score: number) => b.find((x) => score >= Number(x.min) && score <= Number(x.max)) ?? b.find((x) => score >= Number(x.min)) ?? null
    const out = lines.map((l) => {
      const cu = Number(l.cu), sc = Number(l.score)
      const g = Number.isFinite(sc) && l.score !== '' ? grade(sc) : null
      return { ...l, cuN: cu, g, qp: g ? Number(g.points) * cu : 0 }
    })
    const gpa = (xs: typeof out) => { const cu = xs.filter((x) => x.g).reduce((a, x) => a + x.cuN, 0); return cu ? xs.reduce((a, x) => a + x.qp, 0) / cu : null }
    return { out, t1: gpa(out.filter((x) => x.term === 1)), t2: gpa(out.filter((x) => x.term === 2)), cgpa: gpa(out) }
  }, [lines, scale, supported])

  if (err) return <p className="text-sm text-red-700">{err}</p>
  if (!scales) return <p className="text-sm text-ink-muted">Loading...</p>
  const f2 = (n: number | null) => (n === null ? '-' : n.toFixed(2))
  const set = (i: number, p: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)))

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">Grading simulator</h1>
        <p className="page-subtitle">Try fictional scores against your grade boundaries to check the grades, points, GPA and CGPA you expect. Nothing here is saved or published. Configure the scale itself on the <Link href="/settings/tertiary-grading" className="underline">grading settings</Link> page.</p>
      </div>
      {scales.length === 0 ? <p className="text-sm text-ink-muted">No grading scale is configured yet.</p> : (
        <>
          <label className="text-sm text-ink max-w-sm">Grading scale
            <select className={field} value={scaleId} onChange={(e) => setScaleId(e.target.value)}>{scales.map((s) => <option key={s.id} value={s.id}>{s.name}{s.is_active ? ' (active)' : ''}</option>)}</select></label>
          {!supported ? <p className="text-sm rounded px-3 py-2 bg-amber-50 text-amber-800">This scale is not a points scale (or has no boundaries), so the simulator cannot compute it.</p> : (
            <>
              <section className="card p-5 overflow-x-auto">
                <h2 className="text-sm font-semibold text-ink mb-2">Boundaries</h2>
                <table className="w-full text-sm"><caption className="sr-only">Grade boundaries for the selected scale</caption>
                  <thead><tr><th scope="col" className="text-left text-xs px-2 py-1">Grade</th><th scope="col" className="text-left text-xs px-2 py-1">From</th><th scope="col" className="text-left text-xs px-2 py-1">To</th><th scope="col" className="text-left text-xs px-2 py-1">Points</th><th scope="col" className="text-left text-xs px-2 py-1">Remark</th></tr></thead>
                  <tbody>{(scale!.boundaries as Row[]).map((b, i) => <tr key={i} className="border-t border-surface-100"><td className="px-2 py-1">{b.grade}</td><td className="px-2 py-1">{b.min}</td><td className="px-2 py-1">{b.max}</td><td className="px-2 py-1">{b.points}</td><td className="px-2 py-1 text-ink-muted">{b.remark}</td></tr>)}</tbody>
                </table>
              </section>
              <section className="card p-5 flex flex-col gap-3 overflow-x-auto">
                <h2 className="text-sm font-semibold text-ink">Sample results</h2>
                <table className="w-full text-sm"><caption className="sr-only">Editable sample courses and the grades they produce</caption>
                  <thead><tr>{['Semester', 'Course', 'Credit units', 'Score', 'Grade', 'Points', 'Quality points'].map((h) => <th key={h} scope="col" className="text-left text-xs px-2 py-1">{h}</th>)}</tr></thead>
                  <tbody>{calc!.out.map((l, i) => (
                    <tr key={i} className="border-t border-surface-100">
                      <td className="px-2 py-1"><select aria-label="Semester" className={field} value={l.term} onChange={(e) => set(i, { term: Number(e.target.value) as 1 | 2 })}><option value={1}>1</option><option value={2}>2</option></select></td>
                      <td className="px-2 py-1"><input aria-label="Course" className={field} value={l.course} onChange={(e) => set(i, { course: e.target.value })} /></td>
                      <td className="px-2 py-1"><input aria-label="Credit units" type="number" min="0" className={field} value={l.cu} onChange={(e) => set(i, { cu: e.target.value })} /></td>
                      <td className="px-2 py-1"><input aria-label="Score" type="number" min="0" className={field} value={l.score} onChange={(e) => set(i, { score: e.target.value })} /></td>
                      <td className="px-2 py-1 font-medium">{l.g?.grade ?? '-'}</td><td className="px-2 py-1">{l.g ? l.g.points : '-'}</td><td className="px-2 py-1">{l.g ? l.qp.toFixed(2) : '-'}</td>
                    </tr>))}</tbody>
                </table>
                <div className="flex flex-wrap gap-6 text-sm text-ink">
                  <p>Semester 1 GPA: <strong>{f2(calc!.t1)}</strong></p><p>Semester 2 GPA: <strong>{f2(calc!.t2)}</strong></p><p>CGPA after both: <strong>{f2(calc!.cgpa)}</strong></p>
                </div>
                <p className="text-xs text-ink-muted">GPA is quality points divided by credit units, shown to two decimal places. Carry-over, repeat and rounding policies set for your institution are not simulated, so official results may differ in those cases. Official results always come from the results engine.</p>
              </section>
            </>
          )}
        </>
      )}
    </div>
  )
}
