import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { DEFAULT_BANDS, gradeFor } from '@/lib/classTeacher/subjectFile'
import { setEligibility } from '../actions'
import ExportButtons, { type SheetData } from './ExportButtons'
import { checkSoloGenerationAccess } from '@/lib/billing/soloGate'

export const dynamic = 'force-dynamic'

type Def = { name: string; max: number }
const TAG: Record<string, string> = { absent: 'ABS', exempt: 'EXM', withdrawn: 'WDR', new: 'NEW' }
const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(Number(Number(v).toFixed(2))))
const ord = (n: number) => { const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }

export default async function BroadsheetPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const groupId = sp.class ?? ''
  const termId = sp.term ?? ''
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  if (!groupId || !termId) return <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">The broadsheet link is missing the class or the term (class: {groupId || 'none'}, term: {termId || 'none'}). Go back to the workspace and open the broadsheet from there.</p>
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (profile?.organization_id) redirect('/dashboard')

  const [{ data: group }, { data: term }, boardRes] = await Promise.all([
    supabase.from('groups').select('id, name').eq('id', groupId).eq('instructor_id', user.id).maybeSingle(),
    supabase.from('terms').select('id, name, session_id').eq('id', termId).maybeSingle(),
    supabase.rpc('ct_broadsheet', { p_group: groupId, p_term: termId }),
  ])
  if (!group || !term) return <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">This class or term could not be found for your account. Class found: {String(!!group)}. Term found: {String(!!term)}. (class: {groupId}, term: {termId})</p>
  const { data: session } = await supabase.from('academic_sessions').select('name').eq('id', term.session_id).maybeSingle()

  if (boardRes.error) {
    return <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">The broadsheet could not be built: {boardRes.error.message}</p>
  }
  const board: any = boardRes.data ?? {}
  const subjects: any[] = board.subjects ?? []
  const students: any[] = board.students ?? []
  const summary: any = board.summary ?? {}
  const complete = !!summary.complete
  const FREE_ROWS = 10
  const { data: hasPro } = await supabase.rpc('solo_has_pro')
  const upgrade = hasPro === true ? '' : (await checkSoloGenerationAccess(supabase, user.id, termId)).message
  const full = hasPro === true
  const visible = full ? students : students.slice(0, FREE_ROWS)
  const hiddenCount = students.length - visible.length
  const sessionName = session?.name ?? ''
  const { data: impRows } = await supabase.from('ct_imports')
    .select('ct_subject_id, file_name, row_count, matched_count, unmatched_count, missing_count')
    .eq('group_id', groupId).eq('term_id', termId).eq('status', 'active')
  const importNotes: string[] = []
  for (const s of subjects) {
    if (s.source === 'own') continue
    const i: any = (impRows ?? []).find((x: any) => x.ct_subject_id === s.id)
    if (!i) { importNotes.push(`${s.name}: no scores yet.`); continue }
    if (Number(i.matched_count) === 0) importNotes.push(`${s.name}: none of the ${i.row_count} rows in "${i.file_name}" matched a student on this class list, so no scores can appear. The admission numbers must match the class list.`)
    else {
      if (Number(i.unmatched_count) > 0) importNotes.push(`${s.name}: ${i.unmatched_count} row(s) in "${i.file_name}" did not match any student and were left out.`)
      if (Number(i.missing_count) > 0) importNotes.push(`${s.name}: ${i.missing_count} student(s) have no score.`)
    }
  }

  const defsOf = (s: any): Def[] => (Array.isArray(s.components) ? (s.components as Def[]) : [])
  const subjectMax = (s: any) => { const sum = defsOf(s).reduce((a, d) => a + Number(d.max ?? 0), 0); return sum > 0 ? sum : 100 }
  const oddMax = subjects.filter(s => subjectMax(s) !== 100)

  const compVal = (st: any, s: any, name: string): number | null => {
    const c = st.scores?.[s.id]
    if (!c || (c.status && TAG[c.status])) return null
    const v = c.components?.[name]
    return v === undefined || v === null || v === '' ? null : Number(v)
  }
  const stat = (vals: (number | null)[], kind: 'avg' | 'hi' | 'lo') => {
    const n = vals.filter((v): v is number => v !== null && Number.isFinite(v))
    if (n.length === 0) return ''
    if (kind === 'hi') return fmt(Math.max(...n))
    if (kind === 'lo') return fmt(Math.min(...n))
    return fmt(n.reduce((a, b) => a + b, 0) / n.length)
  }
  const gradeOf = (avg: number | null) => (avg === null || avg === undefined ? { grade: '', remark: '' } : gradeFor(DEFAULT_BANDS, Math.round(Number(avg))))
  const totalText = (st: any, subjectId: string) => {
    const c = st.scores?.[subjectId]
    if (!c) return '\u2014'
    if (c.status && TAG[c.status]) return TAG[c.status]
    return c.total === null || c.total === undefined ? '\u2014' : fmt(c.total)
  }

  const dist = new Map<string, number>(DEFAULT_BANDS.map(b => [b.grade, 0]))
  for (const st of students) { if (st.average !== null && st.average !== undefined) { const g = gradeOf(st.average).grade; dist.set(g, (dist.get(g) ?? 0) + 1) } }

  const title = `${group.name} - ${sessionName} ${term.name} Result Broadsheet${complete ? '' : ' (DRAFT - incomplete)'}`
  const tail = ['Grand Total', 'Subjects', 'Average', 'Grade', 'Remark']
  const header: (string | number)[] = ['Pos', 'Admission No', 'Student',
    ...subjects.flatMap(s => [...defsOf(s).map(d => `${d.name} (${fmt(d.max)})`), 'Total']), ...tail]
  const groupHeader: (string | number)[] = ['', '', '', ...subjects.flatMap(s => [s.name, ...defsOf(s).map(() => '')]), '', '', '', '', '']
  let col = 3
  const groupSpans = subjects.map(s => { const len = defsOf(s).length + 1; const g = { start: col, len }; col += len; return g })

  const rows = visible.map(st => {
    const g = gradeOf(st.average)
    const cells: (string | number)[] = []
    for (const s of subjects) {
      for (const d of defsOf(s)) { const v = compVal(st, s, d.name); cells.push(v === null ? '' : fmt(v)) }
      cells.push(totalText(st, s.id))
    }
    return [st.position ? ord(st.position) : '', st.admission_number ?? '', st.name, ...cells, fmt(st.total), st.subjects_counted, fmt(st.average), g.grade, g.remark] as (string | number)[]
  })
  const footerRow = (label: string, kind: 'avg' | 'hi' | 'lo') => {
    const key = kind === 'avg' ? 'average' : kind === 'hi' ? 'highest' : 'lowest'
    return ['', '', label, ...subjects.flatMap(s => [...defsOf(s).map(d => stat(visible.map(st => compVal(st, s, d.name)), kind)), fmt(s[key])]), '', '', '', '', ''] as (string | number)[]
  }
  const footer = [footerRow('Subject average', 'avg'), footerRow('Highest', 'hi'), footerRow('Lowest', 'lo')]

  const sheet: SheetData = {
    fileName: `${group.name}_${term.name}_Broadsheet`.replace(/[^A-Za-z0-9]+/g, '_'),
    title,
    lines: [[`Class: ${group.name}`, `Session: ${sessionName}`, `Term: ${term.name}`, `Students: ${summary.students ?? students.length}${full ? '' : ` (first ${visible.length} shown on the free plan)`}`]],
    groupHeader, groupSpans, header, rows, footer,
    summary: [
      ['Class average', fmt(summary.class_average)], ['Highest average', fmt(summary.highest_average)], ['Lowest average', fmt(summary.lowest_average)],
      ['Best subject', summary.best_subject ?? ''], ['Weakest subject', summary.weakest_subject ?? ''],
      ['Subjects ready', `${summary.subjects_uploaded ?? 0} of ${summary.subjects_required ?? 0}`],
      ...DEFAULT_BANDS.map(b => [`Grade ${b.grade}`, dist.get(b.grade) ?? 0] as [string, number]),
    ],
  }

  const th = 'px-2 py-2 font-semibold text-ink-muted'
  const leadHeaders = header.slice(0, 3)
  const endHeaders = header.slice(header.length - 5)
  const subHeaders = header.slice(3, header.length - 5)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/class-workspace?class=${groupId}&term=${termId}`} className="text-sm text-ink-muted hover:text-brand-500">{'\u2190'} Back to the workspace</Link>
          <h1 className="page-title mt-1">{title}</h1>
        </div>
        {subjects.length > 0 && <ExportButtons data={sheet} />}
      </div>

      {!complete && (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Draft: {summary.subjects_uploaded ?? 0} of {summary.subjects_required ?? 0} subjects are ready. Students are ranked on the subjects available so far.
        </p>
      )}
      {hiddenCount > 0 && (
        <div className="rounded border border-brand-200 bg-brand-50 px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
          <span>Free preview: showing the first {visible.length} of {students.length} students. Exports include the same {visible.length}.</span>
          <Link href="/settings/billing/solo" className="btn-primary btn btn-sm">Unlock all {students.length} students</Link>
        </div>
      )}
      {importNotes.length > 0 && (
        <ul className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 list-disc pl-6">
          {importNotes.map((n, i) => <li key={i}>{n}</li>)}
        </ul>
      )}{oddMax.length > 0 && (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {oddMax.map(s => `${s.name} is out of ${subjectMax(s)}`).join(', ')}. Averages and grades assume every subject is out of 100.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Students with results', `${summary.students_with_results ?? 0} of ${summary.students ?? 0}`],
          ['Class average', fmt(summary.class_average) || '\u2014'],
          ['Highest / lowest average', `${fmt(summary.highest_average) || '\u2014'} / ${fmt(summary.lowest_average) || '\u2014'}`],
          ['Best / weakest subject', `${summary.best_subject ?? '\u2014'} / ${summary.weakest_subject ?? '\u2014'}`],
        ].map(([k, v]) => (
          <div key={k} className="card p-3"><p className="text-xs text-ink-muted">{k}</p><p className="text-sm font-semibold text-ink">{v}</p></div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-ink-muted">
        {DEFAULT_BANDS.map(b => <span key={b.grade} className="rounded bg-surface-50 px-2 py-1">Grade {b.grade}: <strong className="text-ink">{dist.get(b.grade) ?? 0}</strong></span>)}
      </div>

      {subjects.length === 0 ? (
        <p className="text-sm text-ink-muted">Add the class subjects in the workspace first.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-surface-200 text-left">
                {leadHeaders.map((h, i) => <th key={`l${i}`} rowSpan={2} className={`${th} text-left`}>{h}</th>)}
                {subjects.map(s => <th key={s.id} colSpan={defsOf(s).length + 1} className={`${th} text-center border-l border-surface-200 text-ink`}>{s.name}</th>)}
                {endHeaders.map((h, i) => <th key={`e${i}`} rowSpan={2} className={`${th} text-center border-l border-surface-200`}>{h}</th>)}
              </tr>
              <tr className="border-b border-surface-200">
                {subHeaders.map((h, i) => <th key={i} className={`${th} text-center font-normal`}>{String(h)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-surface-100">
                  {r.map((c, ci) => <td key={ci} className={`px-2 py-1.5 ${ci > 2 ? 'text-center font-mono' : ''} ${ci === 2 ? 'font-medium text-ink' : ''}`}>{String(c)}</td>)}
                </tr>
              ))}
              {footer.map((r, ri) => (
                <tr key={`f${ri}`} className="bg-surface-50 font-medium">
                  {r.map((c, ci) => <td key={ci} className={`px-2 py-1.5 ${ci > 2 ? 'text-center font-mono' : ''}`}>{String(c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {hiddenCount > 0 && (
        <div className="card p-4 flex flex-wrap items-center justify-between gap-3 border border-brand-200">
          <p className="text-sm text-ink">Showing the first {visible.length} of {students.length} students on the free plan. {upgrade || 'Subscribe to Solo Teacher Pro to view and export the whole class.'}</p>
          <Link href="/settings/billing/solo" className="btn-primary btn btn-sm">View all {students.length} students</Link>
        </div>
      )}

      {subjects.length > 0 && students.length > 0 && (
        <form action={setEligibility} className="card p-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="group_id" value={groupId} /><input type="hidden" name="term_id" value={termId} />
          <div className="w-full"><h2 className="font-semibold text-sm text-ink">Mark a student for a subject</h2><p className="text-xs text-ink-muted">Absent, exempt, withdrawn and new students are left out of that subject, so their average is calculated on the subjects they actually took.</p></div>
          <select name="learner_id" className="input max-w-xs">{visible.map(s => <option key={s.learner_id} value={s.learner_id}>{s.name}{s.admission_number ? ` (${s.admission_number})` : ''}</option>)}</select>
          <select name="ct_subject_id" className="input max-w-[12rem]">{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select name="status" className="input max-w-[10rem]">
            <option value="absent">Absent</option><option value="exempt">Exempt</option><option value="withdrawn">Withdrawn</option><option value="new">Newly admitted</option><option value="clear">Clear the mark</option>
          </select>
          <input name="note" placeholder="Note (optional)" className="input max-w-xs" />
          <button type="submit" className="btn-secondary btn-sm btn">Save</button>
        </form>
      )}
    </div>
  )
}
