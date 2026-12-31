'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

export default function CertificateManager() {
  const t = useTranslations('certificateManager')
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_certificate_candidates')
    if (error) toast.error(error.message); else setRows((data as any[]) ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  async function issue(r: any) {
    setBusy(r.record_id)
    const { data, error } = await supabase.rpc('issue_graduation_certificate', { p_record_id: r.record_id, p_title: null })
    setBusy(null)
    if (error) toast.error(error.message); else { toast.success(t('issued', { ref: data?.reference ?? '' })); load() }
  }
  async function revoke(r: any) {
    const reason = window.prompt(t('revokePrompt', { ref: r.cert_reference }))
    if (!reason?.trim()) return
    setBusy(r.record_id)
    const { error } = await supabase.rpc('revoke_graduation_certificate', { p_certificate_id: r.cert_id, p_reason: reason })
    setBusy(null)
    if (error) toast.error(error.message); else { toast.success(t('revoked')); load() }
  }

  const needle = q.trim().toLowerCase()
  const shown = rows.filter(r => !needle || `${r.learner_name ?? ''} ${r.admission_number ?? ''} ${r.class_name ?? ''}`.toLowerCase().includes(needle))

  return (
    <div className="flex flex-col gap-4">
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('searchPlaceholder')} className="input input-sm max-w-xs" />
      <div className="card divide-y divide-surface-100">
        {shown.length === 0 && <p className="p-4 text-sm text-ink-muted">{t('none')}</p>}
        {shown.map(r => (
          <div key={r.record_id} className="p-3 text-sm flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">{r.learner_name}{r.admission_number ? <span className="text-xs text-ink-faint"> {r.admission_number}</span> : null}</p>
              <p className="text-xs text-ink-muted">
                {r.class_name ?? t('classNotRecorded')} - {r.session_name ?? t('sessionNotRecorded')} - {t('graduated')} {r.graduated_on ?? t('dateNotRecorded')}
              </p>
              {r.cert_reference && <p className="text-xs text-green-700">{t('certRef', { ref: r.cert_reference })}</p>}
            </div>
            <div className="flex gap-2">
              {r.cert_id ? (
                <>
                  <Link href={`/alumni/certificates/print?id=${r.cert_id}`} className="btn-secondary btn-sm btn">{t('viewPrint')}</Link>
                  <button disabled={busy === r.record_id} onClick={() => revoke(r)} className="btn-secondary btn-sm btn">{t('revoke')}</button>
                </>
              ) : (
                <button disabled={busy === r.record_id} onClick={() => issue(r)} className="btn-primary btn-sm btn">{t('issue')}</button>
              )}
            </div>
          </div>))}
      </div>
    </div>
  )
}