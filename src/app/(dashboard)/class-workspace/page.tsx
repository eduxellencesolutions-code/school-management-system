import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'
import { getCurrentTerm } from '@/lib/academic/currentTerm'
import { addSubject, removeSubject } from './actions'
import Link from 'next/link'
import ImportPanel from './ImportPanel'
import TemplateButtons from './TemplateButtons'

export const dynamic = 'force-dynamic'

const ERR: Record<string, string> = {
  already_added: 'That subject is already in this class.',
  name_required: 'Enter a subject name.',
  subject_not_found: 'That subject was not found in this class.',
  save_failed: 'The subject could not be saved.',
}
const WARN: Record<string, string> = {
  unmatched_students: 'unmatched students', students_missing_from_file: 'students missing from the file',
  incomplete_rows: 'rows without a score', components_differ: 'different assessment columns', grading_differs: 'different grading scale',
}
const when = (v: unknown) => (v ? new Date(String(v)).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '')

export default async function ClassWorkspacePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { user } = await getAuthenticatedUser(supabase)
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('users').select('organization_id').eq('id', user.id).single()
  if (profile?.organization_id) redirect('/dashboard')

  const { data: groups } = await supabase.from('groups').select('id, name').eq('instructor_id', user.id).eq('is_active', true).order('name')
  const { data: sessions } = await supabase.from('academic_sessions').select('id, name').eq('instructor_id', user.id)
  const sessionIds = (sessions ?? []).map(s => s.id)
  const termsRes: { data: any[] | null } = sessionIds.length
    ? await supabase.from('terms').select('id, name, session_id').in('session_id', sessionIds).order('name')
    : { data: [] }
  const terms = termsRes.data ?? []
  const sessionName = (id: string) => (sessions ?? []).find(s => s.id === id)?.name ?? ''

  const current = await getCurrentTerm(supabase)
  const groupId = sp.class || groups?.[0]?.id || ''
  const termId = sp.term || current.termId || ''

  let subjects: any[] = []
  let imports: any[] = []
  let ownChoices: any[] = []
  let board: any = null
  if (groupId && termId) {
    const [s, i, o, b] = await Promise.all([
      supabase.from('ct_subjects').select('id, name, code, source, own_subject_id').eq('group_id', groupId).eq('term_id', termId).order('sequence').order('name'),
      supabase.from('ct_imports').select('ct_subject_id, file_name, uploaded_at, matched_count, unmatched_count, missing_count, warnings').eq('group_id', groupId).eq('term_id', termId).eq('status', 'active'),
      supabase.from('subjects').select('id, name, code').eq('group_id', groupId).eq('is_active', true).order('name'),
      supabase.rpc('ct_broadsheet', { p_group: groupId, p_term: termId }),
    ])
    subjects = s.data ?? []
    imports = i.data ?? []
    const taken = new Set(subjects.map(x => x.own_subject_id).filter(Boolean))
    ownChoices = (o.data ?? []).filter(x => !taken.has(x.id))
    board = b.data
  }
  const summary = board?.summary ?? { subjects_required: 0, subjects_uploaded: 0, students: 0 }
  const uploaded = new Map<string, boolean>((board?.subjects ?? []).map((x: any) => [x.id, !!x.uploaded]))
  const importOf = (id: string) => imports.find(x => x.ct_subject_id === id)
  const pct = summary.subjects_required > 0 ? Math.round((summary.subjects_uploaded / summary.subjects_required) * 100) : 0

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div>
        <h1 className="page-title">Class Teacher Workspace</h1>
        <p className="page-subtitle">Bring the scores of every subject in your class together. Your own subjects are read automatically. Other teachers&apos; subjects come from the files they export.</p>
      </div>

      {sp.error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{ERR[sp.error] ?? 'Something went wrong.'}</p>}

      <form method="get" className="card p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium text-ink mb-1">Class</label>
          <select name="class" defaultValue={groupId} className="input">
            {(groups ?? []).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-ink mb-1">Term</label>
          <select name="term" defaultValue={termId} className="input">
            {terms.map(t => <option key={t.id} value={t.id}>{sessionName(t.session_id)} {'\u2014'} {t.name}</option>)}
          </select>
        </div>
        <button type="submit" className="btn-secondary btn-sm btn">Open</button>
      </form>

      {!groupId && <p className="text-sm text-ink-muted">Create a class first, then come back here.</p>}

      {groupId && termId && (
        <>
          <div className="card p-4 flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold text-sm text-ink">Progress</h2>
              <p className="text-sm text-ink">{summary.subjects_uploaded} of {summary.subjects_required} subjects ready</p>
            </div>
            <div className="h-2 rounded bg-surface-100"><div className="h-2 rounded bg-brand-500" style={{ width: `${pct}%` }} /></div>
            <p className="text-xs text-ink-muted">{summary.students} students in this class.{summary.subjects_required > 0 && summary.subjects_uploaded === summary.subjects_required ? ' Every required subject is in.' : ' The broadsheet is complete when every subject is ready.'}</p>
          </div>

          <div className="card">
            <div className="card-header"><h2 className="font-semibold text-sm text-ink">Subjects for this class</h2></div>
            {subjects.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-muted">No subjects yet. Add the subjects this class takes below.</p>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {subjects.map(s => {
                    const imp = importOf(s.id)
                    const ready = uploaded.get(s.id)
                    return (
                      <tr key={s.id} className="border-b border-surface-100">
                        <td className="px-4 py-2 font-medium text-ink">{s.name}{s.code ? <span className="ml-2 text-xs font-mono text-ink-faint">{s.code}</span> : null}</td>
                        <td className="px-4 py-2 text-xs text-ink-muted">{s.source === 'own' ? 'Your scores (live)' : 'From a file'}</td>
                        <td className="px-4 py-2 text-xs">
                          {ready ? <span className="text-green-700">Ready{imp ? ` \u00b7 ${imp.file_name ?? 'file'} \u00b7 ${when(imp.uploaded_at)}` : ''}</span> : <span className="text-amber-700">{s.source === 'own' ? 'No scores entered yet' : 'Waiting for a file'}</span>}
                          {imp && (imp.warnings ?? []).length > 0 && <span className="ml-2 text-amber-700">{(imp.warnings as any[]).map(w => `${w.count ?? ''} ${WARN[w.code] ?? w.code}`.trim()).join(', ')}</span>}
                        </td>
                        <td className="px-4 py-2 text-right">
                          {s.source === 'import' && <TemplateButtons groupId={groupId} termId={termId} ctSubjectId={s.id} />}{s.source === 'import' && <a href={`/class-workspace/enter?class=${groupId}&term=${termId}&subject=${s.id}`} className="btn-secondary btn-sm btn">Enter scores</a>}
                          <form action={removeSubject}>
                            <input type="hidden" name="id" value={s.id} /><input type="hidden" name="group_id" value={groupId} /><input type="hidden" name="term_id" value={termId} />
                            <button type="submit" className="text-xs text-red-600 hover:underline">Remove</button>
                          </form>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            <div className="grid gap-4 border-t border-surface-100 p-4 md:grid-cols-2">
              <form action={addSubject} className="flex flex-col gap-2">
                <input type="hidden" name="group_id" value={groupId} /><input type="hidden" name="term_id" value={termId} /><input type="hidden" name="kind" value="own" />
                <label className="text-xs font-medium text-ink">A subject you teach</label>
                <select name="own_subject_id" className="input" disabled={ownChoices.length === 0}>
                  {ownChoices.length === 0 ? <option>None left to add</option> : ownChoices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
                <button type="submit" disabled={ownChoices.length === 0} className="btn-secondary btn-sm btn self-start">Add my subject</button>
              </form>
              <form action={addSubject} className="flex flex-col gap-2">
                <input type="hidden" name="group_id" value={groupId} /><input type="hidden" name="term_id" value={termId} /><input type="hidden" name="kind" value="import" />
                <label className="text-xs font-medium text-ink">A subject another teacher handles</label>
                <input name="name" placeholder="Subject name, e.g. English" className="input" required />
                <input name="code" placeholder="Code (optional), e.g. ENG" className="input" />
                <button type="submit" className="btn-secondary btn-sm btn self-start">Add subject</button>
              </form>
            </div>
          </div>

          <Link href={`/class-workspace/broadsheet?class=${groupId}&term=${termId}`} className="btn-primary btn btn-sm self-start">View broadsheet</Link>
          <ImportPanel groupId={groupId} termId={termId} />
        </>
      )}
    </div>
  )
}