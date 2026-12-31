'use client'
// FILE: src/app/(dashboard)/students/import/finalise/page.tsx
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>
const btn = 'rounded bg-brand-500 text-white text-xs font-medium px-3 py-1.5 disabled:opacity-60'

export default function ImportFinalisePage() {
  const tx = useTx('auto.dashboardStudentsImportFinalisePage')
  const [supabase] = useState(() => createClient())
  const [batches, setBatches] = useState<Row[] | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [results, setResults] = useState<Record<string, Row>>({})
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_import_batches')
    if (error) setMsg({ ok: false, text: error.message }); else setBatches(data as Row[])
  }, [supabase])
  useEffect(() => { load() }, [load])

  async function run(fn: string, id: string, label: string) {
    setBusy(true); setMsg(null)
    const { data, error } = await supabase.rpc(fn, { p_batch_id: id })
    setBusy(false)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setResults({ ...results, [`${id}:${fn}`]: data as Row })
    setMsg({ ok: true, text: `${label} finished.` })
    load()
  }

  if (!batches) return <p className="text-sm text-ink-muted">{msg ? msg.text : tx('loading')}</p>

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <div>
        <h1 className="page-title mb-1">{tx('importFollowUp')}</h1>
        <p className="page-subtitle">{tx('afterAStudentImportAssign')} <Link href="/students/import/university" className="underline">{tx('universityImport')}</Link> {tx('page')}</p>
      </div>
      {msg && <p role="status" className={`text-sm rounded px-3 py-2 ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      <p className="text-xs text-ink-muted">{tx('historicNumbersAreReadFrom')} <code>{tx('matriculationNumber')}</code> {tx('columnInTheFileIf')}</p>
      {batches.length === 0 && <p className="text-sm text-ink-muted">{tx('noImportBatchesYet')}</p>}
      {batches.map((b) => {
        const imported = b.row_counts?.imported ?? 0
        const a = results[`${b.id}:assign_curriculum_for_import`]
        const m = results[`${b.id}:apply_import_matric_numbers`]
        return (
          <section key={b.id} className="card p-5 flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-ink">{b.source_filename ?? tx('import')} <span className="text-xs font-normal text-ink-muted">{b.status} - {b.created_at ? new Date(b.created_at).toLocaleString() : ''}</span></h2>
            <p className="text-xs text-ink-muted">
              {Object.entries(b.row_counts ?? {}).map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`).join(', ') || tx('noRows')} -
              {' '}{b.with_curriculum} {tx('of')} {imported} {tx('importedHaveACurriculum')} {b.with_matric} {tx('haveAMatriculationNumber')}
            </p>
            {imported > 0 && (
              <div className="flex gap-2">
                <button className={btn} disabled={busy} onClick={() => run('assign_curriculum_for_import', b.id, 'Curriculum assignment')}>{tx('assignCurricula')}</button>
                <button className={btn} disabled={busy} onClick={() => run('apply_import_matric_numbers', b.id, 'Matriculation numbers')}>{tx('applyHistoricMatriculationNumbers')}</button>
              </div>
            )}
            {[a, m].filter(Boolean).map((r, i) => (
              <div key={i} className="text-xs text-ink">
                <p>{Object.entries(r).filter(([k]) => k !== 'problems').map(([k, v]) => `${String(v)} ${k.replace(/_/g, ' ')}`).join(', ')}</p>
                {(r.problems ?? []).map((p: Row, j: number) => <p key={j} className="text-red-700">{tx('row')} {p.file_row}: {p.message}</p>)}
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
