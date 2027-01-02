'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { saveAs } from 'file-saver'
import { createClient } from '@/lib/supabase/client'
import { CERTIFICATE_DESIGNS, designByKey } from '@/lib/documents/certificateDesigns'
import { renderCertificateBlob, storeIssuedPdf } from '@/lib/documents/certificateFiles'
import { useTranslations as useTx } from 'next-intl'

type Mode = 'k12' | 'tertiary'

export default function BulkCertificates({ mode }: { mode: Mode }) {
  const tx = useTx('auto.componentsAlumniBulkCertificates')
  const supabase = createClient() as any
  const [sessions, setSessions] = useState<any[]>([])
  const [groups, setGroups] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [search, setSearch] = useState('')
  const [programme, setProgramme] = useState('')
  const [report, setReport] = useState<{ rows: any[]; ineligible: any[] } | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [designKey, setDesignKey] = useState(mode === 'k12' ? 'k12_general' : '')
  const [templates, setTemplates] = useState<any[]>([])
  const [templateId, setTemplateId] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [failed, setFailed] = useState<any[]>([])

  const rid = (r: any): string => String(mode === 'k12' ? r.record_id : r.learner_id)

  useEffect(() => {
    (async () => {
      if (mode === 'k12') {
        const s = await supabase.from('academic_sessions').select('id, name, start_date').order('start_date', { ascending: false, nullsFirst: false })
        if (!s.error) setSessions((s.data as any[]) ?? [])
        const g = await supabase.from('groups').select('id, name').order('name')
        if (!g.error) setGroups((g.data as any[]) ?? [])
      }
      const t = await supabase.rpc('list_templates', { p_kind: 'certificate' })
      if (!t.error) setTemplates(((t.data as any[]) ?? []).filter(x => x.status === 'active'))
    })()
  }, [])

  async function loadReport(e?: React.FormEvent) {
    e?.preventDefault()
    setProgress(''); setFailed([])
    const { data, error } = mode === 'k12'
      ? await supabase.rpc('bulk_certificate_report', { p_session_id: sessionId || null, p_group_id: groupId || null })
      : await supabase.rpc('bulk_tertiary_certificate_report', { p_search: search.trim() || null, p_programme: programme.trim() || null })
    if (error) { toast.error(error.message); return }
    const rep = { rows: (data?.rows ?? []) as any[], ineligible: (data?.ineligible ?? []) as any[] }
    setReport(rep)
    setPicked(new Set(rep.rows.filter(r => r.state === 'eligible').map(rid)))
  }
  function toggle(id: string) {
    const n = new Set(picked)
    if (n.has(id)) n.delete(id); else n.add(id)
    setPicked(n)
  }

  async function generate() {
    const ids = Array.from(picked)
    if (ids.length === 0) { toast.error(tx('selectAtLeastOneGraduate')); return }
    setBusy(true); setFailed([]); setProgress('Issuing certificates...')
    const d = designByKey(designKey)
    const opts: Record<string, unknown> = mode === 'k12'
      ? { design_key: d.key, title: d.title, wording: d.wording, accent: d.accent, template_id: templateId || null }
      : { design_key: designKey || '', template_id: templateId || null }
    const issued: any[] = []
    const bad: any[] = []
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50)
      const { data, error } = mode === 'k12'
        ? await supabase.rpc('bulk_issue_certificates', { p_record_ids: batch, p_opts: opts })
        : await supabase.rpc('bulk_issue_tertiary_certificates', { p_learner_ids: batch, p_opts: opts })
      if (error) { toast.error(error.message); break }
      issued.push(...(data?.issued ?? [])); bad.push(...(data?.failed ?? []))
    }
    setFailed(bad)
    const files: { name: string; blob: Blob }[] = []
    for (let i = 0; i < issued.length; i++) {
      setProgress(`Building PDF ${i + 1} of ${issued.length}...`)
      try {
        const { data } = await supabase.rpc('get_document', { p_document_id: issued[i].document_id })
        if (!data) continue
        const blob = await renderCertificateBlob({ id: data.id, reference: data.reference, status: data.status, issued_at: data.issued_at, snapshot: data.snapshot })
        await storeIssuedPdf(String(data.id), blob).catch(() => false)
        const nm = String(data.snapshot?.name ?? 'certificate').replace(/[^\w\- ]+/g, '').trim() || 'certificate'
        files.push({ name: `${nm}_${data.reference}.pdf`, blob })
      } catch { bad.push({ record_id: issued[i].record_id, learner_id: issued[i].learner_id, error: 'The PDF could not be built' }) }
    }
    setFailed([...bad])
    if (files.length > 0) {
      setProgress('Preparing the download...')
      const JSZip = (await import('jszip')).default
      const zip = new JSZip()
      for (const f of files) zip.file(f.name, f.blob)
      saveAs(await zip.generateAsync({ type: 'blob' }), 'certificates.zip')
    }
    setProgress(`${files.length} certificate(s) issued${bad.length ? `, ${bad.length} could not be issued` : ''}.`)
    setBusy(false)
    loadReport()
  }

  const nameOf = (r: any) => String(r.learner_name ?? r.name ?? '')
  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={loadReport} className="card p-4 flex flex-wrap items-end gap-3">
        {mode === 'k12' ? (
          <>
            <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('graduationSession')}
              <select value={sessionId} onChange={e => setSessionId(e.target.value)} className="input input-sm">
                <option value="">{tx('allSessions')}</option>{sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('class')}
              <select value={groupId} onChange={e => setGroupId(e.target.value)} className="input input-sm">
                <option value="">{tx('allClasses')}</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('nameOrMatriculationNumber')}
              <input value={search} onChange={e => setSearch(e.target.value)} className="input input-sm" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('programmeContains')}
              <input value={programme} onChange={e => setProgramme(e.target.value)} className="input input-sm" />
            </label>
          </>
        )}
        <button type="submit" className="btn-primary btn-sm btn">{tx('checkEligibility')}</button>
      </form>

      {report && (
        <>
          <div className="card p-4 flex flex-col gap-3">
            <p className="text-sm font-medium">{tx('validationReport')}</p>
            <p className="text-xs text-ink-muted">{report.rows.filter(r => r.state === 'eligible').length} {tx('readyToIssue')} {report.rows.filter(r => r.state === 'issued').length} {tx('alreadyIssued')} {report.ineligible.length} {tx('notEligible2')}</p>
            <div className="grid gap-2 md:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('design')}
                <select value={designKey} onChange={e => setDesignKey(e.target.value)} className="input input-sm">
                  {mode === 'tertiary' && <option value="">{tx('chooseFromEachProgramme')}</option>}
                  {CERTIFICATE_DESIGNS.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-ink-muted">{tx('template')}
                <select value={templateId} onChange={e => setTemplateId(e.target.value)} className="input input-sm">
                  <option value="">{tx('builtInDesign')}</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-3">
              <button disabled={busy || picked.size === 0} onClick={generate} className="btn-primary btn-sm btn">{tx('issue')} {picked.size} {tx('certificateSAndDownloadZip')}</button>
              {progress && <span className="text-xs text-ink-muted">{progress}</span>}
            </div>
          </div>

          <div className="card divide-y divide-surface-100">
            {report.rows.length === 0 && <p className="p-4 text-sm text-ink-muted">{tx('noGraduatesMatchTheseFilters')}</p>}
            {report.rows.map(r => (
              <label key={rid(r)} className="p-3 text-sm flex items-center gap-3">
                <input type="checkbox" disabled={r.state !== 'eligible' || busy} checked={picked.has(rid(r))} onChange={() => toggle(rid(r))} />
                <span className="flex-1">
                  <span className="font-medium">{nameOf(r)}</span> <span className="text-xs text-ink-faint">{r.admission_number ?? ''}</span>
                  <span className="block text-xs text-ink-muted">{r.class_name ?? r.programme_name ?? ''}{r.classification ? ` - ${r.classification}` : ''}</span>
                </span>
                <span className={r.state === 'eligible' ? 'text-xs text-green-700' : 'text-xs text-ink-faint'}>{r.state === 'eligible' ? tx('ready') : `Already issued ${r.doc_serial ?? ''}`}</span>
              </label>))}
          </div>

          {report.ineligible.length > 0 && (
            <div className="card p-4">
              <p className="text-sm font-medium mb-2">{tx('notEligible')}</p>
              <ul className="text-xs text-ink-muted flex flex-col gap-1">
                {report.ineligible.map((r, i) => <li key={i}>{nameOf(r)} {r.admission_number ? `(${r.admission_number})` : ''}: {r.reason}</li>)}
              </ul>
            </div>
          )}
        </>
      )}

      {failed.length > 0 && (
        <div className="card p-4">
          <p className="text-sm font-medium mb-2 text-red-600">{tx('couldNotBeIssued')}</p>
          <ul className="text-xs text-ink-muted flex flex-col gap-1">{failed.map((f, i) => <li key={i}>{f.error}</li>)}</ul>
        </div>
      )}
      <Link href={mode === 'k12' ? '/alumni/certificates' : '/tertiary/certificates'} className="text-sm text-ink-muted hover:text-ink">{tx('backToCertificates')}</Link>
    </div>
  )
}
