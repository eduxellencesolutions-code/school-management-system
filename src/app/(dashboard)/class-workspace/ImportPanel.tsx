'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { parseSubjectFile, contentChecksum, type ParsedSubjectFile } from '@/lib/classTeacher/subjectFile'
import { importSubjectFile } from './actions'

const WARN: Record<string, string> = {
  unmatched_students: 'admission numbers in the file did not match a student in this class',
  students_missing_from_file: 'students in this class are not in the file',
  incomplete_rows: 'students have no score in the file',
  duplicate_rows_ignored: 'repeated rows were ignored',
  components_differ: 'the assessment columns differ from the class setup',
  grading_differs: 'the grading scale differs from the class setup',
  term_differs: 'the term in the file differs from this term',
  session_differs: 'the session in the file differs from this session',
  class_differs: 'the class name in the file differs from this class',
}

function explain(r: Record<string, any>): string {
  switch (r.error) {
    case 'duplicate_file': return 'This exact file has already been uploaded for this class and term.'
    case 'subject_not_configured': return `"${r.subject}" is not one of this class's subjects yet. Add it in the Subjects list first, then upload again.`
    case 'own_subject': return `"${r.subject}" is one of your own subjects, so it is read directly from Score Entry. No file is needed.`
    case 'subject_already_uploaded': return `"${r.subject}" was already uploaded${r.file_name ? ` (${r.file_name})` : ''}. Replacing it keeps the old file in the history.`
    case 'config_mismatch': return 'The assessment columns in this file differ from the ones already used for this subject. Check the columns before combining.'
    case 'grading_mismatch': return 'The grading scale in this file differs from the one used for this subject.'
    case 'empty_file': return 'The file has no score rows.'
    case 'class_not_found': return 'This class does not belong to your account.'
    case 'subject_missing_in_file': return 'The file does not say which subject it contains.'
    default: return r.message ? String(r.message) : 'The file could not be imported.'
  }
}

type Parsed = { parsed: ParsedSubjectFile; hash: string; fileName: string; edited: boolean }

export default function ImportPanel({ groupId, termId }: { groupId: string; termId: string }) {
  const router = useRouter()
  const [item, setItem] = useState<Parsed | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Record<string, any> | null>(null)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    setItem(null); setResult(null); setError(null)
    if (!file) return
    const parsed = parseSubjectFile(await file.arrayBuffer(), file.name)
    if (parsed.errors.length) { setError(parsed.errors[0]); return }
    if (!parsed.meta) { setError('This is not a standard Eduxellence subject file. Export it from Score Entry using Export Excel or CSV, then upload that file.'); return }
    if (parsed.rows.length === 0) { setError('The file has no student rows.'); return }
    const problems: string[] = []
    for (const r of parsed.rows) {
      const comps = r.components as Record<string, unknown>
      let sum = 0
      let any = false
      for (const c of parsed.meta.components) {
        const raw = comps[c.name]
        if (raw === undefined || raw === null || String(raw).trim() === '') continue
        const v = Number(raw)
        if (!Number.isFinite(v) || v < 0 || v > c.max) { problems.push(`${r.name || r.admission_no}: ${c.name} must be a number from 0 to ${c.max}`); continue }
        comps[c.name] = v
        sum += v
        any = true
      }
      if (any && (r.total === null || r.total === undefined || (r.total as unknown) === '')) Object.assign(r, { total: sum })
    }
    if (problems.length) { setError(`${problems.length} score(s) are outside the allowed range. First: ${problems[0]}`); return }
    const hash = await contentChecksum(parsed.meta, parsed.rows)
    setItem({ parsed, hash, fileName: file.name, edited: !!parsed.meta.checksum && parsed.meta.checksum !== hash })
  }

  async function submit(flags: { replace: boolean; force: boolean }) {
    if (!item || !item.parsed.meta) return
    setBusy(true); setResult(null)
    const m = item.parsed.meta
    const res = await importSubjectFile({
      groupId, termId, fileName: item.fileName, hash: item.hash, ...flags,
      meta: { class: m.class, session: m.session, term: m.term, subject_name: m.subject_name, subject_code: m.subject_code ?? '', components: m.components, grading_fingerprint: m.grading_fingerprint ?? '', exported_by: m.exported_by ?? '' },
      rows: item.parsed.rows.map(r => ({ admission_no: r.admission_no, name: r.name, components: r.components, total: r.total, grade: r.grade ?? null, remark: r.remark ?? null, status: r.status })),
    })
    setBusy(false); setResult(res)
    if (res.ok) router.refresh()
  }

  const m = item?.parsed.meta
  return (
    <div className="card p-4 flex flex-col gap-3">
      <h2 className="font-semibold text-sm text-ink">Import a subject file</h2>
      <p className="text-xs text-ink-muted">Upload the Excel or CSV file another teacher exported from Score Entry. No account access is needed.</p>
      <input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} className="text-sm" />
      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {item && m && !result?.ok && (
        <div className="rounded border border-surface-200 p-3 text-sm flex flex-col gap-2">
          <p><strong>{m.subject_name}</strong>{m.subject_code ? ` (${m.subject_code})` : ''} for {m.class}, {m.session} {m.term}. {item.parsed.rows.length} students. Columns: {m.components.map(c => `${c.name} /${c.max}`).join(', ')}.</p>
          {item.edited && <p className="text-amber-700">The scores in this file were changed after it was exported. They will be imported as they appear now.</p>}
          <div className="flex gap-2 flex-wrap">
            <button disabled={busy} onClick={() => submit({ replace: false, force: false })} className="btn-primary btn btn-sm">{busy ? 'Checking…' : 'Check and import'}</button>
            {result && !result.ok && result.error === 'subject_already_uploaded' && (
              <button disabled={busy} onClick={() => submit({ replace: true, force: false })} className="btn-secondary btn-sm btn">Replace the earlier upload</button>
            )}
            {result && !result.ok && (result.error === 'config_mismatch' || result.error === 'grading_mismatch') && (
              <button disabled={busy} onClick={() => submit({ replace: true, force: true })} className="btn-secondary btn-sm btn">Import anyway</button>
            )}
          </div>
          {result && !result.ok && <p className="rounded bg-amber-50 px-3 py-2 text-amber-800">{explain(result)}</p>}
          {result && !result.ok && result.error === 'config_mismatch' && (
            <p className="text-xs text-ink-muted">Expected: {(result.expected ?? []).map((c: any) => `${c.name} /${c.max}`).join(', ')}. In file: {(result.received ?? []).map((c: any) => `${c.name} /${c.max}`).join(', ')}.</p>
          )}
        </div>
      )}

      {result?.ok && (
        <div className="rounded bg-green-50 px-3 py-2 text-sm text-green-800 flex flex-col gap-1">
          <p><strong>{result.subject}</strong> imported: {result.matched} of {result.rows} rows matched a student.</p>
          {(result.warnings ?? []).map((w: any, i: number) => (
            <p key={i} className="text-amber-800">{w.count ? `${w.count} ` : ''}{WARN[w.code] ?? w.code}{w.file ? ` (file: ${w.file}, expected: ${w.expected})` : ''}.</p>
          ))}
          {(result.unmatched_admission_numbers ?? []).length > 0 && <p className="text-xs">Unmatched admission numbers: {(result.unmatched_admission_numbers as string[]).join(', ')}</p>}
        </div>
      )}
    </div>
  )
}