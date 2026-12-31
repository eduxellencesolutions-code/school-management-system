'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { CERTIFICATE_DESIGNS, designByKey } from '@/lib/documents/certificateDesigns'
import { downloadCertificate, previewCertificate, storeAfterIssue } from '@/lib/documents/certificateFiles'
import { useTranslations as useTx } from 'next-intl'

type Target = { row: any; mode: 'issue' | 'reissue' }

const buildGROUPS = (tx: (key: any) => string): { id: string; label: string }[] => ([
  { id: 'higher', label: tx('higherInstitutions') },
  { id: 'general', label: tx('general') },
])

export default function TertiaryCertificateCentre() {
  const tx = useTx('auto.componentsAlumniTertiaryCertificateCentre')
  const GROUPS = buildGROUPS(tx)
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [q, setQ] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const [designKey, setDesignKey] = useState('higher_custom')
  const [title, setTitle] = useState('')
  const [wording, setWording] = useState('')
  const [accent, setAccent] = useState('#1f2937')
  const [qualification, setQualification] = useState('')
  const [reason, setReason] = useState('')
  const [templates, setTemplates] = useState<any[]>([])
  const [templateId, setTemplateId] = useState('')
  const [history, setHistory] = useState<Record<string, any[]>>({})

  useEffect(() => { supabase.rpc('list_templates', { p_kind: 'certificate' }).then((r: any) => { if (!r.error) setTemplates(((r.data as any[]) ?? []).filter(t => t.status === 'active')) }) }, [])

  async function search(e?: React.FormEvent) {
    e?.preventDefault()
    const { data, error } = await supabase.rpc('list_tertiary_certificate_candidates', { p_search: q.trim() || null })
    if (error) toast.error(error.message); else setRows((data as any[]) ?? [])
    setLoaded(true)
  }
  function pickDesign(key: string) {
    const d = designByKey(key)
    setDesignKey(d.key); setTitle(d.title); setWording(d.wording); setAccent(d.accent)
  }
  async function openForm(row: any, mode: 'issue' | 'reissue') {
    setBusy('form')
    const { data, error } = await supabase.rpc('tertiary_certificate_check', { p_learner_id: row.learner_id })
    setBusy(null)
    if (error) { toast.error(error.message); return }
    pickDesign(mode === 'reissue' && row.doc_design ? row.doc_design : (data?.suggested_design ?? 'higher_custom'))
    setQualification(data?.qualification ?? ''); setReason(''); setTemplateId(mode === 'reissue' ? String(row.doc_template_id ?? '') : ''); setTarget({ row, mode })
  }
  const opts = () => ({ design_key: designKey, title, wording, accent, qualification, template_id: templateId || null })

  async function preview() {
    if (!target) return
    setBusy('form')
    const { data, error } = await supabase.rpc('preview_tertiary_certificate', { p_learner_id: target.row.learner_id, p_opts: opts() })
    if (error) { setBusy(null); toast.error(error.message); return }
    try { await previewCertificate({ reference: 'PREVIEW', status: 'draft', issued_at: null, snapshot: data }) } catch { toast.error(tx('thePreviewCouldNotBe')) }
    setBusy(null)
  }
  async function submit() {
    if (!target) return
    if (target.mode === 'reissue' && !reason.trim()) { toast.error(tx('enterTheReasonForReissuing')); return }
    setBusy('form')
    const { data, error } = target.mode === 'issue'
      ? await supabase.rpc('issue_tertiary_certificate', { p_learner_id: target.row.learner_id, p_opts: opts() })
      : await supabase.rpc('reissue_tertiary_certificate', { p_document_id: target.row.doc_id, p_reason: reason, p_opts: opts() })
    setBusy(null)
    if (error) { toast.error(error.message); return }
    toast.success(`${target.mode === 'issue' ? 'Issued' : 'Reissued'} ${data?.serial ?? ''}`)
    if (data?.document_id) { void storeAfterIssue(String(data.document_id)).catch(() => false) }
    setTarget(null); setHistory({}); search()
  }
  async function download(docId: string) {
    setBusy(docId)
    const { data, error } = await supabase.rpc('get_document', { p_document_id: docId })
    if (error || !data) { setBusy(null); toast.error(error?.message ?? tx('documentNotFound')); return }
    try { await downloadCertificate({ id: data.id, pdf_path: data.pdf_path, reference: data.reference, status: data.status, issued_at: data.issued_at, snapshot: data.snapshot }) } catch { toast.error(tx('thePdfCouldNotBe')) }
    setBusy(null)
  }
  async function revoke(row: any) {
    const why = window.prompt(`Reason for revoking ${row.doc_reference}:`)
    if (!why?.trim()) return
    setBusy(row.doc_id)
    const { error } = await supabase.rpc('revoke_document', { p_document_id: row.doc_id, p_reason: why })
    setBusy(null)
    if (error) toast.error(error.message); else { toast.success(tx('certificateRevoked')); setHistory({}); search() }
  }
  async function toggleHistory(row: any) {
    if (history[row.learner_id]) { const h = { ...history }; delete h[row.learner_id]; setHistory(h); return }
    const { data, error } = await supabase.rpc('list_document_history', { p_source_id: row.learner_id })
    if (error) toast.error(error.message); else setHistory({ ...history, [row.learner_id]: (data as any[]) ?? [] })
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={search} className="flex gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={tx('searchByNameOrMatriculation')} className="input input-sm max-w-xs" />
        <button type="submit" className="btn-primary btn-sm btn">{tx('search')}</button>
      </form>
      <div className="card divide-y divide-surface-100">
        {!loaded && <p className="p-4 text-sm text-ink-muted">{tx('searchToListGraduatesWhose')}</p>}
        {loaded && rows.length === 0 && <p className="p-4 text-sm text-ink-muted">{tx('noGraduatesWithAnApproved')}</p>}
        {rows.map(r => (
          <div key={r.learner_id} className="p-3 text-sm flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">{r.learner_name}{r.admission_number ? <span className="text-xs text-ink-faint"> {r.admission_number}</span> : null}</p>
                <p className="text-xs text-ink-muted">{r.programme_name ?? ''}{r.classification ? ` - ${r.classification}` : ''}{r.approved_at ? ` - approved ${new Date(r.approved_at).toLocaleDateString('en-GB')}` : ''}</p>
                {r.doc_id && <p className="text-xs text-green-700">{tx('issued')} {r.doc_serial ?? ''} - {r.doc_reference}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {r.doc_id ? (
                  <>
                    <button disabled={busy === r.doc_id} onClick={() => download(r.doc_id)} className="btn-primary btn-sm btn">{tx('downloadPdf')}</button>
                    <button disabled={busy === 'form'} onClick={() => openForm(r, 'reissue')} className="btn-secondary btn-sm btn">{tx('reissue')}</button>
                    <button disabled={busy === r.doc_id} onClick={() => revoke(r)} className="btn-secondary btn-sm btn">{tx('revoke')}</button>
                  </>
                ) : (
                  <button disabled={busy === 'form'} onClick={() => openForm(r, 'issue')} className="btn-primary btn-sm btn">{tx('generateCertificate')}</button>
                )}
                <Link href={`/alumni/documents?learner=${r.learner_id}`} className="btn-secondary btn-sm btn">{tx('studentDocuments')}</Link>
                {Number(r.doc_count) > 0 && <button onClick={() => toggleHistory(r)} className="btn-secondary btn-sm btn">{history[r.learner_id] ? tx('hideHistory') : `History (${r.doc_count})`}</button>}
              </div>
            </div>

            {history[r.learner_id] && (
              <ul className="text-xs text-ink-muted flex flex-col gap-1 border-t border-surface-100 pt-2">
                {history[r.learner_id].filter(h => h.reference).map(h => (
                  <li key={h.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{h.serial ?? h.reference}</span>
                    <span>{h.status}</span>
                    <span>{h.issued_at ? new Date(h.issued_at).toLocaleDateString('en-GB') : ''}</span>
                    {h.reason && <span>{tx('reissueReason')} {h.reason}</span>}
                    {h.revoke_reason && <span>{tx('revoked')} {h.revoke_reason}</span>}
                    <button disabled={busy === h.id} onClick={() => download(h.id)} className="underline">PDF</button>
                  </li>
                ))}
              </ul>
            )}

            {target && target.row.learner_id === r.learner_id && (
              <div className="border border-surface-200 rounded p-3 flex flex-col gap-3 bg-surface-50">
                <p className="font-medium">{target.mode === 'issue' ? tx('generateCertificate') : tx('reissueCertificate')}</p>
                <div className="grid gap-2 md:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('design')}
                    <select value={designKey} onChange={e => pickDesign(e.target.value)} className="input input-sm">
                      {GROUPS.map(g => (
                        <optgroup key={g.id} label={g.label}>
                          {CERTIFICATE_DESIGNS.filter(d => d.group === g.id).map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('template')}
                    <select value={templateId} onChange={e => setTemplateId(e.target.value)} className="input input-sm">
                      <option value="">{tx('builtInDesign')}</option>
                      {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('accentColour')}
                    <input type="color" value={accent} onChange={e => setAccent(e.target.value)} className="h-8 w-16" />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('certificateTitle')}
                    <input value={title} onChange={e => setTitle(e.target.value)} className="input input-sm" maxLength={120} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('qualificationAwarded')}
                    <input value={qualification} onChange={e => setQualification(e.target.value)} className="input input-sm" maxLength={120} />
                  </label>
                </div>
                <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('wordingUse')} {'{qualification}'}, {'{session}'})
                  <textarea value={wording} onChange={e => setWording(e.target.value)} className="input" rows={2} maxLength={400} />
                </label>
                {target.mode === 'reissue' && (
                  <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('reasonForReissuingRequired')}
                    <input value={reason} onChange={e => setReason(e.target.value)} className="input input-sm" placeholder="e.g. Classification corrected after review" />
                  </label>
                )}
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy === 'form'} onClick={preview} className="btn-secondary btn-sm btn">{tx('preview')}</button>
                  <button disabled={busy === 'form'} onClick={submit} className="btn-primary btn-sm btn">{target.mode === 'issue' ? tx('issueCertificate') : tx('reissueCertificate')}</button>
                  <button onClick={() => setTarget(null)} className="text-xs text-ink-muted hover:underline">{tx('cancel')}</button>
                </div>
              </div>
            )}
          </div>))}
      </div>
    </div>
  )
}
