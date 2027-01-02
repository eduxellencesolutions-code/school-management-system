'use client'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { downloadCertificate, previewCertificate, storeAfterIssue } from '@/lib/documents/certificateFiles'
import { useTranslations as useTx } from 'next-intl'

const buildLABELS = (tx: (key: any) => string): Record<string, string> => ({ official: tx('official'), student_copy: tx('studentCopy'), provisional: tx('provisional') })

export default function TranscriptCentre() {
  const tx = useTx('auto.componentsAlumniTranscriptCentre')
  const LABELS = buildLABELS(tx)
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [q, setQ] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [target, setTarget] = useState<any | null>(null)
  const [check, setCheck] = useState<any | null>(null)
  const [label, setLabel] = useState('official')
  const [templates, setTemplates] = useState<any[]>([])
  const [templateId, setTemplateId] = useState('')
  async function loadTemplates() {
    const { data } = await supabase.rpc('list_transcript_templates')
    setTemplates(((data as any[]) ?? []).filter(x => x.status === 'active'))
  }

  async function search(e?: React.FormEvent) {
    e?.preventDefault()
    const { data, error } = await supabase.rpc('list_transcript_candidates', { p_search: q.trim() || null })
    if (error) toast.error(error.message); else setRows((data as any[]) ?? [])
    setLoaded(true)
  }
  async function openForm(row: any) {
    setBusy('form')
    const { data, error } = await supabase.rpc('transcript_check', { p_learner_id: row.learner_id })
    setBusy(null)
    if (error) { toast.error(error.message); return }
    setCheck(data); setTarget(row); setLabel(data?.official_allowed ? 'official' : 'provisional'); void loadTemplates()
  }
  async function preview() {
    if (!target) return
    setBusy('form')
    const { data, error } = await supabase.rpc('preview_transcript', { p_learner_id: target.learner_id, p_label: label, p_opts: { template_id: templateId } })
    if (error) { setBusy(null); toast.error(error.message); return }
    try { await previewCertificate({ reference: 'PREVIEW', status: 'draft', issued_at: null, snapshot: data }) } catch { toast.error(tx('thePreviewCouldNotBe')) }
    setBusy(null)
  }
  async function issue() {
    if (!target) return
    setBusy('form')
    const { data, error } = await supabase.rpc('issue_transcript', { p_learner_id: target.learner_id, p_label: label, p_opts: { template_id: templateId } })
    setBusy(null)
    if (error) { toast.error(error.message); return }
    toast.success(`Issued ${data?.serial ?? ''}`)
    if (data?.document_id) { void storeAfterIssue(String(data.document_id)).catch(() => false) }
    setTarget(null); search()
  }
  async function download(id: string) {
    setBusy(id)
    const { data, error } = await supabase.rpc('get_document', { p_document_id: id })
    if (error || !data) { setBusy(null); toast.error(error?.message ?? tx('documentNotFound')); return }
    try { await downloadCertificate({ id: data.id, pdf_path: data.pdf_path, reference: data.reference, status: data.status, issued_at: data.issued_at, snapshot: data.snapshot }) } catch { toast.error(tx('thePdfCouldNotBe')) }
    setBusy(null)
  }
  async function reissue(doc: any) {
    const why = window.prompt('Reason for reissuing this transcript (for example, a corrected result):')
    if (!why?.trim()) return
    setBusy(doc.id)
    const { data, error } = await supabase.rpc('reissue_transcript', { p_document_id: doc.id, p_reason: why })
    setBusy(null)
    if (error) { toast.error(error.message); return }
    toast.success(`Reissued ${data?.serial ?? ''}`)
    if (data?.document_id) { void storeAfterIssue(String(data.document_id)).catch(() => false) }
    search()
  }
  async function revoke(doc: any) {
    const why = window.prompt(`Reason for revoking ${doc.reference}:`)
    if (!why?.trim()) return
    setBusy(doc.id)
    const { error } = await supabase.rpc('revoke_document', { p_document_id: doc.id, p_reason: why })
    setBusy(null)
    if (error) toast.error(error.message); else { toast.success(tx('transcriptRevoked')); search() }
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={search} className="flex gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={tx('searchByNameOrAdmission')} className="input input-sm max-w-xs" />
        <button type="submit" className="btn-primary btn-sm btn">{tx('search')}</button>
      </form>
      <div className="card divide-y divide-surface-100">
        {!loaded && <p className="p-4 text-sm text-ink-muted">{tx('searchForAStudentTo')}</p>}
        {loaded && rows.length === 0 && <p className="p-4 text-sm text-ink-muted">{tx('noStudentsFound')}</p>}
        {rows.map(r => (
          <div key={r.learner_id} className="p-3 text-sm flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">{r.learner_name}{r.admission_number ? <span className="text-xs text-ink-faint"> {r.admission_number}</span> : null}</p>
                <p className="text-xs text-ink-muted">{r.class_name ?? tx('noClass')} - {r.learner_status ?? ''} - {r.published_terms} {tx('publishedTermS')}</p>
              </div>
              <button disabled={busy === 'form'} onClick={() => openForm(r)} className="btn-primary btn-sm btn">{tx('generateTranscript')}</button>
            </div>
            {(r.docs ?? []).map((d: any) => (
              <div key={d.id} className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <span className="text-green-700 font-medium">{LABELS[d.label] ?? d.label} {d.serial ?? ''}</span>
                <span>{d.reference}</span>
                <button disabled={busy === d.id} onClick={() => download(d.id)} className="underline">{tx('download')}</button>
                <button disabled={busy === d.id} onClick={() => reissue(d)} className="underline">{tx('reissue')}</button>
                <button disabled={busy === d.id} onClick={() => revoke(d)} className="underline">{tx('revoke')}</button>
              </div>
            ))}
            {target && target.learner_id === r.learner_id && check && (
              <div className="border border-surface-200 rounded p-3 flex flex-col gap-3 bg-surface-50">
                <p className="text-xs text-ink-muted">{check.published_terms} {tx('publishedTermSOnRecord')}</p>
                {(check.missing_terms ?? []).length > 0 && (
                  <p className="text-xs text-amber-700">{tx('resultsAreNotPublishedYet')} {(check.missing_terms as any[]).map(m => `${m.session ?? ''} ${m.term ?? ''}`.trim()).join('; ')}{tx('anOfficialTranscriptNeedsThese')}</p>
                )}
                {check.published_terms === 0 && <p className="text-xs text-red-600">{tx('thisStudentHasNoPublished')}</p>}
                <label className="flex flex-col gap-1 text-xs text-ink-muted max-w-xs">{tx('transcriptType')}
                  <select value={label} onChange={e => setLabel(e.target.value)} className="input input-sm">
                    <option value="official" disabled={!check.official_allowed}>{tx('official')}</option>
                    <option value="student_copy">{tx('studentCopyUnofficial')}</option>
                    <option value="provisional">{tx('provisional')}</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-ink-muted max-w-xs">{tx('template')}
                  <select value={templateId} onChange={e => setTemplateId(e.target.value)} className="input input-sm">
                    <option value="">{tx('builtInLayout')}</option>
                    {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy === 'form' || check.published_terms === 0} onClick={preview} className="btn-secondary btn-sm btn">{tx('preview')}</button>
                  <button disabled={busy === 'form' || check.published_terms === 0} onClick={issue} className="btn-primary btn-sm btn">{tx('issueTranscript')}</button>
                  <button onClick={() => setTarget(null)} className="text-xs text-ink-muted hover:underline">{tx('cancel')}</button>
                </div>
              </div>
            )}
          </div>))}
      </div>
    </div>
  )
}
