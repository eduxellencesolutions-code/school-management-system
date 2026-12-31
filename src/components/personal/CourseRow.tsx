'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveCourseRowAction, deleteCourseAction, deleteEvidenceAction } from '@/app/my-academics/actions'
import TrustBadge from '@/components/personal/TrustBadge'
import { useTranslations as useTx } from 'next-intl'

type Course = {
  id: string; code: string; title: string | null; credit_unit: number; entry_mode: 'score' | 'grade' | 'special'; score: number | null
  grade_letter: string | null; grade_points: number | null; outcome: string | null; source: string; attempt_no: number
}
type FileRef = { id: string; file_name: string }

const SPECIAL = ['incomplete', 'deferred', 'withdrawn', 'exempt']

export default function CourseRow({ course, termId, letters, files, back }: { course: Course; termId: string; letters: string[]; files: FileRef[]; back: string }) {
  const tx = useTx('auto.componentsPersonalCourseRow')
  const router = useRouter()
  const locked = course.source === 'lecturer_released' || course.source === 'institution_verified'
  const [f, setF] = useState({
    code: course.code, title: course.title ?? '', credit: String(course.credit_unit), mode: course.entry_mode,
    score: course.score != null ? String(course.score) : '', grade: course.entry_mode === 'grade' ? (course.grade_letter ?? '') : '',
    special: SPECIAL.includes(course.outcome ?? '') ? (course.outcome as string) : 'incomplete',
  })
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const version = useRef(0)
  const pending = useRef(false)

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pending.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  function update(patch: Partial<typeof f>) {
    const next = { ...f, ...patch }
    setF(next)
    setStatus('saving')
    pending.current = true
    version.current += 1
    const v = version.current
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const res = await saveCourseRowAction({ id: course.id, termId, ...next })
      if (version.current !== v) return
      pending.current = false
      if (res.ok) { setStatus('saved'); setMessage(''); router.refresh() } else { setStatus('error'); setMessage(res.message ?? tx('notSaved')) }
    }, 700)
  }

  const cell = 'py-1.5 pr-2 align-top'
  return (
    <>
      <tr className="border-b border-surface-50">
        <td className={cell}><input value={f.code} disabled={locked} onChange={e => update({ code: e.target.value })} className="input input-sm w-24" /></td>
        <td className={cell}><input value={f.title} disabled={locked} onChange={e => update({ title: e.target.value })} placeholder={tx('title')} className="input input-sm w-44" /></td>
        <td className={cell}><input value={f.credit} type="number" step="0.5" min="0.5" disabled={locked} onChange={e => update({ credit: e.target.value })} className="input input-sm w-16" /></td>
        <td className={cell}>
          <div className="flex gap-1">
            <select value={f.mode} disabled={locked} onChange={e => update({ mode: e.target.value as typeof f.mode })} className="input input-sm w-24">
              <option value="score">{tx('score')}</option><option value="grade">{tx('grade')}</option><option value="special">{tx('special')}</option>
            </select>
            {f.mode === 'score' && <input value={f.score} type="number" step="0.01" min="0" disabled={locked} onChange={e => update({ score: e.target.value })} placeholder={tx('score')} className="input input-sm w-20" />}
            {f.mode === 'grade' && (
              <select value={f.grade} disabled={locked} onChange={e => update({ grade: e.target.value })} className="input input-sm w-20">
                <option value="">{tx('grade')}</option>{letters.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            )}
            {f.mode === 'special' && (
              <select value={f.special} disabled={locked} onChange={e => update({ special: e.target.value })} className="input input-sm w-28">
                {SPECIAL.map(x => <option key={x} value={x}>{x}</option>)}
              </select>
            )}
          </div>
        </td>
        <td className={cell}>{course.grade_letter ?? (course.outcome && SPECIAL.includes(course.outcome) ? course.outcome : '-')}{course.attempt_no > 1 ? <span className="block text-[10px] text-amber-700">{tx('attempt')} {course.attempt_no}</span> : null}</td>
        <td className={cell}>{course.grade_points != null ? course.grade_points : '-'}</td>
        <td className={cell}><TrustBadge source={course.source} /></td>
        <td className={`${cell} text-[11px]`}>
          {status === 'saving' && <span className="text-ink-faint">{tx('saving')}</span>}
          {status === 'saved' && <span className="text-green-700">{tx('saved')}</span>}
          {status === 'error' && <span className="text-red-600">{message}</span>}
        </td>
        <td className={`${cell} text-right`}>
          <form action={deleteCourseAction} onSubmit={e => { if (!confirm(tx('removeThisCourseAndIts'))) e.preventDefault() }}>
            <input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={course.id} />
            <button type="submit" className="text-xs text-red-600 hover:underline">{tx('remove')}</button>
          </form>
        </td>
      </tr>
      <tr className="border-b border-surface-100">
        <td colSpan={9} className="pb-2 pl-1">
          <details className="text-xs text-ink-muted">
            <summary className="cursor-pointer">{tx('evidence')} {files.length > 0 ? `(${files.length})` : ''}{tx('attachAResultSlipOr')}</summary>
            <div className="mt-2 flex flex-col gap-2">
              {files.map(fl => (
                <div key={fl.id} className="flex items-center gap-3">
                  <a href={`/api/my-academics/evidence/${fl.id}`} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">{fl.file_name}</a>
                  <form action={deleteEvidenceAction}><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={fl.id} /><button type="submit" className="text-red-600 hover:underline">{tx('remove')}</button></form>
                </div>
              ))}
              <form action="/api/my-academics/evidence" method="post" encType="multipart/form-data" className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="course_id" value={course.id} /><input type="hidden" name="back" value={back} />
                <input type="file" name="file" required accept="application/pdf,image/png,image/jpeg,image/webp" />
                <button type="submit" className="btn-secondary btn-sm btn">{tx('upload')}</button>
                <span className="text-[10px] text-ink-faint">{tx('pdfPngJpegOrWebp')}</span>
              </form>
            </div>
          </details>
        </td>
      </tr>
    </>
  )
}