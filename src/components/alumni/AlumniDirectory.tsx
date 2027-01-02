'use client'

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>

export default function AlumniDirectory({ mode = 'school' }: { mode?: 'school' | 'solo' }) {
  const tx = useTx('auto.componentsAlumniAlumniDirectory')
  const supabase = createClient()
  const [data, setData] = useState<Row>({ rows: [], total: 0, sessions: [], classes: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [f, setF] = useState({ search: '', session: '', group: '', from: '', to: '' })
  const [target, setTarget] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    const { data: d, error: e } = await supabase.rpc(mode === 'solo' ? 'solo_get_alumni' : 'get_alumni', {
      p_search: f.search.trim() || null, p_session: f.session || null, p_group: f.group || null,
      p_from: f.from || null, p_to: f.to || null, p_limit: 100, p_offset: 0,
    })
    if (e) setError(e.message)
    else setData(d as Row)
    setLoading(false)
  }, [supabase, f, mode])

  useEffect(() => { const t = setTimeout(() => void load(), 300); return () => clearTimeout(t) }, [load])

  async function reactivate(learnerId: string) {
    setBusy(true)
    const { error: e } = mode === 'solo'
      ? await supabase.rpc('solo_reactivate_graduate', { p_learner: learnerId, p_reason: reason, p_to_group: null })
      : await supabase.rpc('reactivate_graduate', { p_learner: learnerId, p_reason: reason })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    toast.success(tx('studentReactivatedAndTheChange'))
    setTarget(null); setReason('')
    await load()
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="page-title">{tx('alumniRecords')}</h1>
        <p className="page-subtitle">{tx('graduatedStudentsTheyAreNot')}</p>
      </div>

      <div className="card p-4 flex flex-wrap gap-3 text-sm">
        <input className="border border-surface-200 rounded px-2 py-1" placeholder={tx('searchNameOrAdmissionNumber')} value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} />
        <select className="border border-surface-200 rounded px-2 py-1" value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })}>
          <option value="">{tx('allGraduationSessions')}</option>
          {(data.sessions ?? []).map((s: Row) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="border border-surface-200 rounded px-2 py-1" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })}>
          <option value="">{tx('allFinalClasses')}</option>
          {(data.classes ?? []).map((c: Row) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="flex items-center gap-1">{tx('from')} <input type="date" className="border border-surface-200 rounded px-2 py-1" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label className="flex items-center gap-1">{tx('to')} <input type="date" className="border border-surface-200 rounded px-2 py-1" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
      </div>

      {error && <div className="card p-4 text-sm text-red-600 bg-red-50 border-red-100">{error}</div>}
      {loading && <div className="text-sm text-ink-muted flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> {tx('loading')}</div>}
      {!loading && !error && (data.rows ?? []).length === 0 && <div className="card p-8 text-center text-sm text-ink-muted">{tx('noGraduatedStudentsMatch')}</div>}

      <div className="flex flex-col gap-2">
        {(data.rows ?? []).map((r: Row) => (
          <div key={r.learner_id} className="card p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{r.first_name} {r.last_name} {r.admission_number && <span className="text-xs text-ink-faint font-mono ml-1">{r.admission_number}</span>}</p>
                <p className="text-xs text-ink-muted">
                  {r.kind === 'tertiary' ? tx('higherInstitution') : r.kind === 'solo' ? tx('yourClass') : tx('school')}
                  {r.final_class ? ` | Final class: ${r.final_class}` : ''}
                  {r.session_name ? ` | Session: ${r.session_name}` : ''}
                  {r.graduated_on ? ` | Graduated: ${new Date(r.graduated_on).toLocaleDateString('en-NG')}` : ''}
                  {r.final_cgpa != null ? ` | CGPA: ${Number(r.final_cgpa).toFixed(2)}` : ''}
                  {r.classification ? ` | ${r.classification}` : ''}
                </p>
                <p className="text-xs text-ink-faint">{tx('certificate')} {String(r.certificate_status).replace('_', ' ')} {tx('transcript')} {String(r.transcript_status).replace('_', ' ')}</p>
              </div>
              <div className="flex gap-2">
                {mode !== 'solo' && <a className="btn-secondary btn btn-sm" href={`/students/${r.learner_id}`}>{tx('viewRecord')}</a>}
                {r.kind !== 'tertiary' && <button className="btn-secondary btn btn-sm" onClick={() => { setTarget(target === r.learner_id ? null : r.learner_id); setReason('') }}>{tx('correctGraduation')}</button>}
              </div>
            </div>
            {target === r.learner_id && (
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <input className="border border-surface-200 rounded px-2 py-1 flex-1 min-w-[240px]" placeholder={tx('reasonForReactivatingThisStudent')} value={reason} onChange={(e) => setReason(e.target.value)} />
                <button className="btn-primary btn btn-sm" disabled={busy || !reason.trim()} onClick={() => reactivate(r.learner_id)}>{tx('reactivateStudent')}</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}