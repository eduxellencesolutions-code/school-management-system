'use client'
import { useCallback, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'
import { downloadCertificate, storeAfterIssue } from '@/lib/documents/certificateFiles'

export default function LearnerDocuments({ learnerId }: { learnerId: string }) {
  const t = useTranslations('learnerDocs')
  const locale = useLocale()
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_learner_documents', { p_learner_id: learnerId })
    if (error) toast.error(error.message); else setRows((data as any[]) ?? [])
    setLoaded(true)
  }, [learnerId])
  useEffect(() => { load() }, [load])

  async function download(id: string) {
    setBusy(id)
    const { data, error } = await supabase.rpc('get_document', { p_document_id: id })
    if (error || !data) { setBusy(null); toast.error(error?.message ?? t('notFound')); return }
    try { await downloadCertificate({ id: data.id, pdf_path: data.pdf_path, reference: data.reference, status: data.status, issued_at: data.issued_at, snapshot: data.snapshot }) } catch { toast.error(t('pdfBuildFail')) }
    setBusy(null)
  }
  async function toggleRelease(d: any) {
    setBusy(d.id)
    if (!d.student_visible && !d.has_pdf) {
      const ok = await storeAfterIssue(d.id).catch(() => false)
      if (!ok) { setBusy(null); toast.error(t('pdfStoreFail')); return }
    }
    const { error } = await supabase.rpc('set_document_student_access', { p_document_id: d.id, p_visible: !d.student_visible })
    setBusy(null)
    if (error) toast.error(error.message); else { toast.success(d.student_visible ? t('releaseWithdrawn') : t('released')); load() }
  }

  return (
    <div className="card divide-y divide-surface-100">
      {loaded && rows.length === 0 && <p className="p-4 text-sm text-ink-muted">{t('none')}</p>}
      {rows.map(d => (
        <div key={d.id} className="p-3 text-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-medium">{d.title} <span className="text-xs text-ink-faint">{d.kind}</span></p>
            <p className="text-xs text-ink-muted">
              {d.serial ?? d.reference} - {d.status} - {d.issued_at ? new Date(d.issued_at).toLocaleDateString(locale) : t('notIssued')}{d.reason ? ` - ${d.reason}` : ''}
            </p>
            {d.student_visible && <p className="text-xs text-green-700">{t('visible')}</p>}
          </div>
          <div className="flex gap-2">
            {d.legacy
              ? <a href="/tertiary/transcripts" className="btn-secondary btn-sm btn">{t('openInTranscripts')}</a>
              : <button disabled={busy === d.id} onClick={() => download(d.id)} className="btn-secondary btn-sm btn">{t('downloadPdf')}</button>}
            {!d.legacy && d.status === 'issued' && (
              <button disabled={busy === d.id} onClick={() => toggleRelease(d)} className="btn-secondary btn-sm btn">{d.student_visible ? t('withdrawRelease') : t('releaseToStudent')}</button>
            )}
          </div>
        </div>))}
    </div>
  )
}