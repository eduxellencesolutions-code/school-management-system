'use client'
import { useState } from 'react'
import { useTranslations as useTx } from 'next-intl'

type Comp = { id?: string | null; name?: string | null; max_score?: number | string | null; weight?: number | string | null }
type Row = { id: string; name: string; max: string; weight: string }
type Preset = { parts: { name: string; marks: number }[] }

const PRESETS: Preset[] = [
  { parts: [{ name: 'Continuous assessment', marks: 30 }, { name: 'Exam', marks: 70 }] },
  { parts: [{ name: 'Continuous assessment', marks: 40 }, { name: 'Exam', marks: 60 }] },
  { parts: [{ name: 'CA 1', marks: 20 }, { name: 'CA 2', marks: 20 }, { name: 'Exam', marks: 60 }] },
  { parts: [{ name: 'Assignment', marks: 10 }, { name: 'Test', marks: 20 }, { name: 'Exam', marks: 70 }] },
]

const blank = (): Row => ({ id: '', name: '', max: '', weight: '' })
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const label = (p: Preset) => p.parts.map(x => `${x.name} ${x.marks}`).join(' + ')

export default function ComponentsForm({ action, back, courseId, locked, initial }: {
  action: (f: FormData) => void | Promise<void>
  back: string
  courseId: string
  locked: boolean
  initial: Comp[]
}) {
  const tx = useTx('auto.componentsPersonalComponentsForm')
  const [rows, setRows] = useState<Row[]>(() => {
    const r = initial.map(c => ({ id: str(c.id), name: str(c.name), max: str(c.max_score), weight: str(c.weight) }))
    while (r.length < 5) r.push(blank())
    return r
  })
  const [advanced, setAdvanced] = useState(() =>
    initial.some(c => c.max_score != null && c.weight != null && Number(c.max_score) !== Number(c.weight)))
  const [changed, setChanged] = useState(false)

  const total = rows.filter(r => r.name.trim() !== '').reduce((a, r) => a + (Number(advanced ? r.weight : r.max) || 0), 0)
  const ok = Math.abs(total - 100) < 0.005
  const hadScores = initial.some(c => c.id)

  const edit = (i: number, patch: Partial<Row>) => {
    setRows(rs => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)))
    setChanged(true)
  }
  const apply = (p: Preset) => {
    setRows(rs => rs.map((r, i) => {
      const x = p.parts[i]
      return { ...r, name: x ? x.name : '', max: x ? String(x.marks) : '', weight: x ? String(x.marks) : '' }
    }))
    setAdvanced(false)
    setChanged(true)
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="course_id" value={courseId} />

      {!locked && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-ink-faint">{tx('startFromAReadyMade')}</span>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p, i) => (
              <button key={i} type="button" onClick={() => apply(p)} className="btn-secondary btn-sm btn">{label(p)}</button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-12 gap-2 text-xs text-ink-faint">
        <span className={advanced ? 'col-span-6' : 'col-span-8'}>{tx('nameOfThePart')}</span>
        {advanced ? (
          <>
            <span className="col-span-3">{tx('highestMarkYouEnter')}</span>
            <span className="col-span-3">{tx('countsToward100As')}</span>
          </>
        ) : (
          <span className="col-span-4">{tx('marksItCarries')}</span>
        )}
      </div>

      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-12 gap-2">
          <input type="hidden" name={`c_id_${i}`} value={r.id} />
          <input name={`c_name_${i}`} value={r.name} onChange={e => edit(i, { name: e.target.value })} disabled={locked}
            placeholder={i === 0 ? 'e.g. Continuous assessment' : i === 1 ? 'e.g. Exam' : ''}
            className={`input input-sm ${advanced ? 'col-span-6' : 'col-span-8'}`} />
          {advanced ? (
            <>
              <input name={`c_max_${i}`} type="number" step="0.01" value={r.max} onChange={e => edit(i, { max: e.target.value })} disabled={locked} className="input input-sm col-span-3" />
              <input name={`c_weight_${i}`} type="number" step="0.01" value={r.weight} onChange={e => edit(i, { weight: e.target.value })} disabled={locked} className="input input-sm col-span-3" />
            </>
          ) : (
            <>
              <input name={`c_max_${i}`} type="number" step="0.01" value={r.max}
                onChange={e => edit(i, { max: e.target.value, weight: e.target.value })} disabled={locked} className="input input-sm col-span-4" />
              <input type="hidden" name={`c_weight_${i}`} value={r.max} />
            </>
          )}
        </div>
      ))}

      <div className="flex items-center justify-between text-xs">
        <span className={ok ? 'text-green-700' : 'text-amber-700'}>
          {total} {tx('of100MarksUsed')}{ok ? '. Ready to finalise.' : total < 100 ? `. ${Math.round((100 - total) * 100) / 100} more needed.` : `. ${Math.round((total - 100) * 100) / 100} too many.`}
        </span>
        {!locked && (
          <button type="button" onClick={() => setAdvanced(a => !a)} className="text-brand-600 hover:underline">
            {advanced ? tx('backToSimpleView') : tx('advancedScoredOutOfA')}
          </button>
        )}
      </div>
      {advanced && (
        <p className="text-xs text-ink-faint">{tx('useThisWhenAPart')}</p>
      )}
      {changed && hadScores && !locked && (
        <p className="text-xs text-amber-700">{tx('partsYouRenameKeepTheir')}</p>
      )}
      {!locked && <div><button type="submit" className="btn-primary btn-sm btn">{tx('saveComponents')}</button></div>}
    </form>
  )
}