'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { useTranslations as useTx } from 'next-intl'

type Row = Record<string, any>

export default function LevelCoordinatorsPage() {
  const tx = useTx('auto.dashboardSettingsLevelCoordinatorsPage')
  const supabase = useMemo(() => createClient() as any, [])
  const [rows, setRows] = useState<Row[]>([])
  const [staff, setStaff] = useState<Row[]>([])
  const [depts, setDepts] = useState<Row[]>([])
  const [progs, setProgs] = useState<Row[]>([])
  const [levels, setLevels] = useState<string[]>([])
  const [userId, setUserId] = useState('')
  const [deptId, setDeptId] = useState('')
  const [progId, setProgId] = useState('')
  const [level, setLevel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    const [a, b, c, d, e] = await Promise.all([
      supabase.rpc('list_level_coordinators'),
      supabase.rpc('list_level_coordinator_candidates'),
      supabase.from('departments').select('id, name').eq('is_active', true).order('name'),
      supabase.from('programmes').select('id, name, department_id').eq('is_active', true).order('name'),
      supabase.rpc('list_level_options'),
    ])
    if (a.error) { setError(a.error.message); return }
    setRows((a.data ?? []) as Row[]); setStaff((b.data ?? []) as Row[]); setDepts((c.data ?? []) as Row[]); setProgs((d.data ?? []) as Row[]); setLevels((e.data ?? []) as string[])
  }, [supabase])
  useEffect(() => { void load() }, [load])

  async function assign() {
    if (!userId || !deptId || !level) { toast.error(tx('chooseThePersonTheDepartment')); return }
    setBusy(true)
    const { error: e } = await supabase.rpc('assign_level_coordinator', { p_user_id: userId, p_department_id: deptId, p_programme_id: progId || null, p_level: level })
    setBusy(false)
    if (e) { toast.error(e.message); return }
    toast.success(tx('levelCoordinatorAssigned'))
    setProgId(''); setLevel('')
    void load()
  }
  async function end(id: string) {
    if (!window.confirm(tx('endThisAssignmentThePerson'))) return
    const { error: e } = await supabase.rpc('end_level_coordinator_assignment', { p_id: id })
    if (e) toast.error(e.message); else { toast.success(tx('assignmentEnded')); void load() }
  }

  const deptProgs = progs.filter(p => p.department_id === deptId)
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title mb-1">{tx('levelCoordinators')}</h1>
        <p className="page-subtitle">{tx('aLevelCoordinatorSeesThe')}</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-ink">{tx('assignALevelCoordinator')}</h2>
        <div className="grid gap-2 md:grid-cols-2">
          <select className="input input-sm" value={userId} onChange={e => setUserId(e.target.value)}>
            <option value="">{tx('chooseAStaffMember')}</option>
            {staff.map(s => <option key={s.id} value={s.id}>{s.name} ({s.email})</option>)}
          </select>
          <select className="input input-sm" value={deptId} onChange={e => { setDeptId(e.target.value); setProgId('') }}>
            <option value="">{tx('chooseADepartment')}</option>
            {depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select className="input input-sm" value={progId} onChange={e => setProgId(e.target.value)} disabled={!deptId}>
            <option value="">{tx('allProgrammesInTheDepartment')}</option>
            {deptProgs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select className="input input-sm" value={level} onChange={e => setLevel(e.target.value)}>
            <option value="">{tx('chooseALevel')}</option>
            {levels.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        <div><button disabled={busy} onClick={assign} className="btn-primary btn-sm btn">{busy ? tx('saving') : tx('assign')}</button></div>
        {levels.length === 0 && <p className="text-xs text-ink-muted">{tx('noStudentLevelsAreRecorded')}</p>}
      </section>

      <section className="card p-4 flex flex-col gap-2">
        <h2 className="font-semibold text-ink">{tx('currentAssignments')}</h2>
        {rows.length === 0 ? <p className="text-sm text-ink-muted">{tx('noLevelCoordinatorsYet')}</p> : (
          <ul className="divide-y divide-surface-100">
            {rows.map(r => (
              <li key={String(r.id)} className="py-2 text-sm flex flex-wrap items-center justify-between gap-2">
                <span><strong>{String(r.name ?? '')}</strong> <span className="text-xs text-ink-muted">{String(r.email ?? '')}</span><br />
                  {String(r.department)}{r.programme ? ` - ${String(r.programme)}` : ' - all programmes'} {tx('level')} {String(r.level)}</span>
                <button onClick={() => end(String(r.id))} className="text-xs text-red-600 hover:underline">{tx('endAssignment')}</button>
              </li>))}
          </ul>
        )}
      </section>
    </div>
  )
}
