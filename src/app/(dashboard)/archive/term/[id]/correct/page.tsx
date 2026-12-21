import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requireSolo } from '@/lib/archive/solo'
import { archiveRpc } from '@/lib/archive/rpc'
import { fmtDate } from '@/components/archive/ui'
import { correctScoreAction } from '../../../actions'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

export default async function CorrectScorePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params
  const sp = await searchParams
  const one = (k: string): string => {
    const v = sp[k]
    return (Array.isArray(v) ? v[0] : v) ?? ''
  }
  const learnerId = one('learner')
  const { supabase } = await requireSolo()

  const { data: archive, error } = await archiveRpc(supabase, 'solo_archive_term', { p_term_id: id })
  if (error || !archive) notFound()
  if (!archive.archived) redirect(`/archive/term/${id}/close`)
  const students: any[] = (archive.classes ?? []).flatMap((c: any) => (c.students ?? []).map((s: any) => ({ ...s, class: c.class })))
  const student = students.find((s: any) => s.learner_id === learnerId)

  let rows: any[] = []
  let history: any[] = []
  if (student) {
    const { data: sr } = await archiveRpc(supabase, 'solo_term_score_rows', { p_term_id: id, p_learner_id: learnerId })
    rows = sr?.rows ?? []
    const { data: corr } = await archiveRpc(supabase, 'solo_term_corrections', { p_term_id: id })
    history = (corr?.corrections ?? []).filter((c: any) => c.learner_id === learnerId)
  }

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <Link href={`/archive/term/${id}`} className="text-sm text-ink-muted hover:text-ink flex items-center gap-1"><ArrowLeft size={13} /> {archive.term.session} / {archive.term.name}</Link>
      <div>
        <h1 className="page-title">Correct an archived result</h1>
        <p className="page-subtitle">Every correction keeps the original value, the new value, your reason and the time. Nothing is overwritten silently.</p>
      </div>

      {one('saved') === '1' && <p className="text-sm text-green-700">Correction saved. Generate a new report card to reflect it; the original stays in the archive.</p>}
      {one('saved') === '0' && <p className="text-sm text-ink-muted">That score was already the same, so nothing changed.</p>}
      {one('msg') && <p className="text-sm text-red-600">{one('msg')}</p>}

      {!student ? (
        <div className="card p-5">
          <h2 className="font-semibold text-sm text-ink mb-2">Choose a student</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {students.map((s: any) => (
              <li key={s.learner_id}>
                <Link href={`/archive/term/${id}/correct?learner=${s.learner_id}`} className="hover:underline">{s.name}</Link>
                <span className="text-xs text-ink-faint"> {s.class}</span>
              </li>
            ))}
            {students.length === 0 && <li className="text-ink-faint">No results were recorded in this term.</li>}
          </ul>
        </div>
      ) : (
        <>
          <h2 className="font-semibold text-ink">{student.name}</h2>
          {rows.map((r: any) => (
            <form key={r.score_id} action={correctScoreAction} className="card p-4 grid gap-3 md:grid-cols-6 items-end">
              <input type="hidden" name="term_id" value={id} />
              <input type="hidden" name="learner_id" value={learnerId} />
              <input type="hidden" name="score_id" value={r.score_id} />
              <div className="md:col-span-2">
                <p className="text-sm text-ink">{r.subject}</p>
                <p className="text-xs text-ink-muted">{r.component}: currently {r.score}{r.max_score != null ? ` of ${r.max_score}` : ''}</p>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-ink-faint">New score</label>
                <input name="new_score" type="number" step="any" min="0" max={r.max_score ?? undefined} required className="input input-sm" />
              </div>
              <div className="md:col-span-2 flex flex-col gap-1">
                <label className="text-xs text-ink-faint">Reason (required)</label>
                <input name="reason" required className="input input-sm" />
              </div>
              <button type="submit" className="btn-primary btn-sm btn">Save correction</button>
            </form>
          ))}
          {rows.length === 0 && <p className="text-sm text-ink-faint">No individual scores found for this student in this term.</p>}

          {history.length > 0 && (
            <div className="card p-5">
              <h2 className="font-semibold text-sm text-ink mb-2">Revision history</h2>
              <ul className="flex flex-col gap-2 text-sm">
                {history.map((c: any) => (
                  <li key={c.id}>
                    {c.subject} ({c.component}): {c.original_score} to {c.corrected_score}
                    <span className="block text-xs text-ink-muted">Revision {c.revision} &middot; {fmtDate(c.corrected_at)} &middot; {c.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}