'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { saveAs } from 'file-saver'
import { createClient } from '@/lib/supabase/client'
import type { LayoutField } from '@/lib/documents/certificateFields'
import { readPdfFirstPage } from '@/lib/documents/templateRender'
import { qrDataUrl } from '@/lib/documents/certificateFiles'
import { DEFAULT_TABLE, SAMPLE_TRANSCRIPT, TRANSCRIPT_FIELD_DEFS, defaultTranscriptField, transcriptText, type TableRegion } from '@/lib/documents/transcriptFields'

const PAPERS: Record<string, [number, number]> = { A4: [595.28, 841.89], Letter: [612, 792] }
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const css = (family?: string) => (family === 'Times' ? 'Times New Roman, serif' : family === 'Courier' ? 'Courier New, monospace' : 'Arial, sans-serif')

async function sniff(file: File): Promise<'pdf' | 'png' | 'jpeg' | null> {
  const b = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg'
  return null
}

export default function TranscriptTemplateEditor({ templateId }: { templateId: string | null }) {
  const supabase = createClient() as any
  const router = useRouter()
  const [id, setId] = useState<string | null>(templateId)
  const [name, setName] = useState('')
  const [status, setStatus] = useState('draft')
  const [versions, setVersions] = useState<any[]>([])
  const [bgUrl, setBgUrl] = useState<string | null>(null)
  const [bgMime, setBgMime] = useState<string | null>(null)
  const [bgFile, setBgFile] = useState<File | null>(null)
  const [bgPath, setBgPath] = useState<string | null>(null)
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const [paper, setPaper] = useState('A4')
  const [page, setPage] = useState({ width: 595.28, height: 841.89 })
  const [fields, setFields] = useState<LayoutField[]>([])
  const [table, setTable] = useState<TableRegion>(DEFAULT_TABLE)
  const [sel, setSel] = useState<string | null>(null)
  const [addKey, setAddKey] = useState('')
  const [busy, setBusy] = useState(false)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [boxW, setBoxW] = useState(700)
  const drag = useRef<null | { key: string; mode: 'move' | 'resize'; sx: number; sy: number; x: number; y: number; w: number; h: number; rw: number; rh: number }>(null)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => setBoxW(el.getBoundingClientRect().width || 700)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [bgUrl])

  const showBackground = useCallback(async (path: string, mime: string | null) => {
    const { data } = await supabase.storage.from('document-templates').createSignedUrl(path, 300)
    if (!data?.signedUrl) { toast.error('The design could not be loaded.'); return }
    if (mime === 'application/pdf') {
      try { const res = await fetch(data.signedUrl); const r = await readPdfFirstPage(await res.arrayBuffer()); setBgUrl(r.dataUrl) }
      catch { toast.error('The PDF design could not be displayed.') }
    } else setBgUrl(data.signedUrl)
  }, [])

  useEffect(() => {
    (async () => {
      if (!templateId) return
      const { data, error } = await supabase.rpc('get_template', { p_template_id: templateId })
      if (error) { toast.error(error.message); return }
      setName(data.template.name); setStatus(data.template.status); setVersions(data.versions ?? [])
      const cur = data.current
      if (cur) {
        setBgPath(cur.background_path); setBgMime(cur.background_mime)
        setPage(cur.layout.page); setFields(cur.layout.fields ?? []); setTable({ ...DEFAULT_TABLE, ...(cur.layout.table ?? {}) })
        await showBackground(cur.background_path, cur.background_mime)
      }
    })()
  }, [templateId])

  const onMove = useCallback((e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = ((e.clientX - d.sx) / d.rw) * 100
    const dy = ((e.clientY - d.sy) / d.rh) * 100
    setFields(prev => prev.map(f => f.key !== d.key ? f
      : d.mode === 'move'
        ? { ...f, x: clamp(d.x + dx, 0, 100 - f.w), y: clamp(d.y + dy, 0, 100 - f.h) }
        : { ...f, w: clamp(d.w + dx, 2, 100 - f.x), h: clamp(d.h + dy, 1, 100 - f.y) }))
  }, [])
  const onUp = useCallback(() => {
    drag.current = null
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
  }, [onMove])
  useEffect(() => () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp) }, [onMove, onUp])

  function startDrag(e: React.PointerEvent, key: string, mode: 'move' | 'resize') {
    e.preventDefault(); e.stopPropagation()
    const f = fields.find(x => x.key === key)
    if (!f || !boxRef.current) return
    setSel(key)
    const rect = boxRef.current.getBoundingClientRect()
    drag.current = { key, mode, sx: e.clientX, sy: e.clientY, x: f.x, y: f.y, w: f.w, h: f.h, rw: rect.width, rh: rect.height }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  function applyPaper(p: string, nw: number, nh: number) {
    const [a, b] = PAPERS[p] ?? PAPERS.A4
    setPage(nw >= nh ? { width: b, height: a } : { width: a, height: b })
  }
  async function onFile(file: File | null) {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) { toast.error('The design must be under 10 MB.'); return }
    const kind = await sniff(file)
    if (!kind) { toast.error('Use a PDF, PNG or JPEG file. Word files must be saved as PDF first.'); return }
    if (kind === 'pdf') {
      try { const r = await readPdfFirstPage(await file.arrayBuffer()); setBgUrl(r.dataUrl); setPage({ width: r.width, height: r.height }); setNatural(null) }
      catch { toast.error('That PDF could not be read. Export it again or use a PNG or JPEG.'); return }
      setBgMime('application/pdf')
    } else {
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => { setNatural({ w: img.naturalWidth, h: img.naturalHeight }); applyPaper(paper, img.naturalWidth, img.naturalHeight) }
      img.src = url
      setBgUrl(url); setBgMime(kind === 'png' ? 'image/png' : 'image/jpeg')
    }
    setBgFile(file)
  }

  function addField() {
    if (!addKey || fields.some(f => f.key === addKey)) return
    setFields([...fields, defaultTranscriptField(addKey, page)]); setSel(addKey); setAddKey('')
  }
  const patch = (key: string, p: Partial<LayoutField>) => setFields(prev => prev.map(f => f.key === key ? { ...f, ...p } : f))
  const patchTable = (p: Partial<TableRegion>) => setTable(prev => ({ ...prev, ...p }))

  async function save() {
    if (!name.trim()) { toast.error('Enter a template name.'); return }
    if (!bgFile && !bgPath) { toast.error('Upload your letterhead or design first.'); return }
    if (!fields.some(f => f.key === 'student_name')) { toast.error('Add the student name field.'); return }
    if (table.first_top + table.bottom_margin > 95) { toast.error('The results table has no room. Move it up or reduce the bottom margin.'); return }
    setBusy(true)
    let path: string | null = null
    let mime: string | null = null
    if (bgFile) {
      const { data: scope } = await supabase.rpc('my_document_scope')
      if (!scope) { setBusy(false); toast.error('Your account is not set up for documents.'); return }
      const ext = bgMime === 'application/pdf' ? 'pdf' : bgMime === 'image/png' ? 'png' : 'jpg'
      path = `${scope}/templates/${crypto.randomUUID()}.${ext}`
      const up = await supabase.storage.from('document-templates').upload(path, bgFile, { contentType: bgMime ?? undefined, upsert: false })
      if (up.error) { setBusy(false); toast.error(up.error.message); return }
      mime = bgMime
    }
    const { data, error } = await supabase.rpc('save_template', {
      p_template_id: id, p_kind: 'transcript', p_name: name.trim(), p_qualification_type_id: null,
      p_background_path: path, p_background_mime: mime, p_layout: { page, fields, table },
    })
    setBusy(false)
    if (error) { toast.error(error.message); return }
    toast.success(`Saved as version ${data?.version_no}`)
    setBgFile(null)
    if (!id && data?.template_id) { setId(data.template_id); router.replace(`/alumni/templates/transcripts/editor?id=${data.template_id}`) }
    else router.refresh()
  }

  async function previewPdf() {
    if (!bgFile && !bgPath) { toast.error('Upload your letterhead or design first.'); return }
    setBusy(true)
    try {
      let bytes: Uint8Array | null = null
      if (bgFile) bytes = new Uint8Array(await bgFile.arrayBuffer())
      else if (bgPath) {
        const { data } = await supabase.storage.from('document-templates').createSignedUrl(bgPath, 120)
        if (data?.signedUrl) { const res = await fetch(data.signedUrl); if (res.ok) bytes = new Uint8Array(await res.arrayBuffer()) }
      }
      const qr = await qrDataUrl('https://example.org/verify/document?ref=SAMPLE')
      const { renderTemplatedTranscriptPdf } = await import('@/lib/documents/transcriptTemplateRender')
      const blob = await renderTemplatedTranscriptPdf({
        doc: { reference: 'DC-SAMP-LE00-0000-0000', status: 'draft', issued_at: new Date().toISOString(), snapshot: SAMPLE_TRANSCRIPT } as any,
        layout: { page, fields, table }, bgBytes: bytes, bgMime, assets: { qr, logo: null, sigs: [null, null, null, null], seal: null }, preview: true, verifyHost: window.location.origin,
      })
      if (!window.open(URL.createObjectURL(blob), '_blank')) saveAs(blob, 'Transcript_Template_Preview.pdf')
    } catch { toast.error('The preview could not be built.') }
    setBusy(false)
  }
  async function setTplStatus(s: string) {
    if (!id) return
    const { error } = await supabase.rpc('set_template_status', { p_template_id: id, p_status: s })
    if (error) toast.error(error.message); else { setStatus(s); toast.success(s === 'active' ? 'Template activated' : 'Template updated') }
  }
  async function restore(vid: string) {
    if (!id || !vid) return
    const { error } = await supabase.rpc('restore_template_version', { p_template_id: id, p_version_id: vid })
    if (error) toast.error(error.message); else { toast.success('Version restored as the newest version'); window.location.reload() }
  }

  const scale = boxW / page.width
  const selected = fields.find(f => f.key === sel) ?? null
  const selDef = TRANSCRIPT_FIELD_DEFS.find(d => d.key === sel)
  const unused = TRANSCRIPT_FIELD_DEFS.filter(d => !fields.some(f => f.key === d.key))
  const num = (label: string, k: keyof TableRegion, lo: number, hi: number) => (
    <label className="flex flex-col gap-1">{label}
      <input type="number" step={0.5} min={lo} max={hi} value={Number(table[k] ?? 0)} onChange={e => patchTable({ [k]: clamp(Number(e.target.value) || 0, lo, hi) } as Partial<TableRegion>)} className="input input-sm" />
    </label>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-xs text-ink-muted max-w-md">Template name
          <input value={name} onChange={e => setName(e.target.value)} className="input input-sm" maxLength={120} placeholder="e.g. Official transcript on letterhead" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">Your letterhead or page design (PDF, PNG or JPEG, under 10 MB). It repeats on every page.
          <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={e => onFile(e.target.files?.[0] ?? null)} />
        </label>
        {natural && (
          <label className="flex flex-col gap-1 text-xs text-ink-muted max-w-xs">Paper size
            <select value={paper} onChange={e => { setPaper(e.target.value); applyPaper(e.target.value, natural.w, natural.h) }} className="input input-sm">
              <option value="A4">A4</option><option value="Letter">Letter</option>
            </select>
          </label>
        )}
        <div className="flex flex-wrap gap-2 items-center">
          <button disabled={busy} onClick={save} className="btn-primary btn-sm btn">Save as new version</button>
          <button disabled={busy} onClick={previewPdf} className="btn-secondary btn-sm btn">Preview with a long sample transcript</button>
          {id && status !== 'active' && <button onClick={() => setTplStatus('active')} className="btn-secondary btn-sm btn">Activate</button>}
          {id && status === 'active' && <button onClick={() => setTplStatus('inactive')} className="btn-secondary btn-sm btn">Deactivate</button>}
          {id && versions.length > 1 && (
            <select defaultValue="" onChange={e => restore(e.target.value)} className="input input-sm max-w-[180px]">
              <option value="">Restore a version</option>
              {versions.map(v => <option key={v.id} value={v.id}>Version {v.version_no}</option>)}
            </select>
          )}
          <span className="text-xs text-ink-muted">Status: {status}</span>
          <Link href="/alumni/templates/transcripts" className="text-xs text-ink-muted hover:underline">Back to transcript templates</Link>
        </div>
      </div>

      {bgUrl ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <div>
            <div ref={boxRef} onPointerDown={() => setSel(null)} style={{ position: 'relative', width: '100%', maxWidth: 700, aspectRatio: `${page.width} / ${page.height}`, background: '#fff', border: '1px solid #ddd', userSelect: 'none', touchAction: 'none' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bgUrl} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
              <div style={{ position: 'absolute', left: `${table.x}%`, width: `${table.w}%`, top: `${table.first_top}%`, bottom: `${table.bottom_margin}%`, background: 'rgba(37,99,235,0.08)', border: '1px solid #2563eb', pointerEvents: 'none' }}>
                <span style={{ fontSize: 10, color: '#1d4ed8', padding: 2, display: 'block' }}>Results table, page 1</span>
              </div>
              <div style={{ position: 'absolute', left: `${table.x}%`, width: `${table.w}%`, top: `${table.cont_top}%`, borderTop: '1px dashed #16a34a', pointerEvents: 'none' }}>
                <span style={{ fontSize: 10, color: '#15803d', background: 'rgba(255,255,255,0.7)' }}>Table starts here on later pages</span>
              </div>
              {fields.map(f => {
                const def = TRANSCRIPT_FIELD_DEFS.find(d => d.key === f.key)
                const isImg = def?.type === 'image'
                const text = isImg ? '' : `${f.key === 'page_number' ? '' : f.prefix ?? ''}${transcriptText(f.key, SAMPLE_TRANSCRIPT, { reference: 'DC-SAMP-LE00-0000-0000', issued_at: new Date().toISOString() }, f)}`
                return (
                  <div key={f.key} onPointerDown={e => startDrag(e, f.key, 'move')}
                    style={{ position: 'absolute', left: `${f.x}%`, top: `${f.y}%`, width: `${f.w}%`, height: `${f.h}%`, overflow: 'hidden', cursor: 'move',
                      border: sel === f.key ? '2px solid #2563eb' : '1px dashed #64748b', background: isImg ? 'rgba(148,163,184,0.25)' : 'transparent',
                      opacity: f.visible === false ? 0.35 : 1, color: f.color ?? '#111', fontFamily: css(f.fontFamily), fontSize: (f.fontSize ?? 11) * scale,
                      fontWeight: f.bold ? 700 : 400, fontStyle: f.italic ? 'italic' : 'normal', textAlign: f.align ?? 'left', lineHeight: f.lineHeight ?? 1.2,
                      display: 'flex', alignItems: 'center', justifyContent: f.align === 'center' ? 'center' : f.align === 'right' ? 'flex-end' : 'flex-start' }}>
                    {isImg ? <span style={{ fontSize: 10, color: '#475569' }}>{def?.label}</span> : <span style={{ width: '100%' }}>{text}</span>}
                    <div onPointerDown={e => startDrag(e, f.key, 'resize')} style={{ position: 'absolute', right: 0, bottom: 0, width: 12, height: 12, background: '#2563eb', cursor: 'nwse-resize' }} />
                  </div>
                )
              })}
            </div>
            <p className="text-xs text-ink-faint mt-1">Drag the header fields into your letterhead. The blue area is where the results table begins on page 1. The green line is where it starts on every later page.</p>
          </div>

          <div className="card p-3 flex flex-col gap-3 h-fit">
            <div className="flex flex-col gap-2 text-xs text-ink-muted border-b border-surface-100 pb-3">
              <p className="font-medium text-ink text-sm">Results table area (% of page)</p>
              <div className="grid grid-cols-2 gap-2">
                {num('Left edge', 'x', 0, 90)}{num('Width', 'w', 20, 100)}
                {num('Starts at, page 1', 'first_top', 0, 95)}{num('Starts at, later pages', 'cont_top', 0, 50)}
                {num('Bottom margin', 'bottom_margin', 0, 40)}{num('Text size', 'font_size', 6, 14)}
              </div>
            </div>
            <div className="flex gap-2">
              <select value={addKey} onChange={e => setAddKey(e.target.value)} className="input input-sm flex-1">
                <option value="">Add a field</option>
                {unused.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
              </select>
              <button onClick={addField} className="btn-secondary btn-sm btn">Add</button>
            </div>
            {selected ? (
              <div className="flex flex-col gap-2 text-xs text-ink-muted">
                <p className="font-medium text-ink text-sm">{selDef?.label}</p>
                {selDef?.type === 'text' && (
                  <>
                    <label className="flex flex-col gap-1">Font
                      <select value={selected.fontFamily ?? 'Helvetica'} onChange={e => patch(selected.key, { fontFamily: e.target.value as LayoutField['fontFamily'] })} className="input input-sm">
                        <option value="Helvetica">Sans-serif</option><option value="Times">Serif</option><option value="Courier">Monospace</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">Size (points)
                      <input type="number" min={4} max={120} value={selected.fontSize ?? 11} onChange={e => patch(selected.key, { fontSize: clamp(Number(e.target.value) || 11, 4, 120) })} className="input input-sm" />
                    </label>
                    <div className="flex gap-3">
                      <label className="flex items-center gap-1"><input type="checkbox" checked={Boolean(selected.bold)} onChange={e => patch(selected.key, { bold: e.target.checked })} /> Bold</label>
                      <label className="flex items-center gap-1"><input type="checkbox" checked={Boolean(selected.italic)} onChange={e => patch(selected.key, { italic: e.target.checked })} /> Italic</label>
                    </div>
                    <label className="flex flex-col gap-1">Alignment
                      <select value={selected.align ?? 'left'} onChange={e => patch(selected.key, { align: e.target.value as LayoutField['align'] })} className="input input-sm">
                        <option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">Colour
                      <input type="color" value={selected.color ?? '#111111'} onChange={e => patch(selected.key, { color: e.target.value })} className="h-8 w-16" />
                    </label>
                    <label className="flex flex-col gap-1">Label before the text (optional)
                      <input value={selected.prefix ?? ''} maxLength={40} onChange={e => patch(selected.key, { prefix: e.target.value })} className="input input-sm" placeholder="e.g. Name: " />
                    </label>
                    {['date_of_birth', 'enrollment_date', 'issue_date', 'status_line'].includes(selected.key) && (
                      <label className="flex flex-col gap-1">Date format
                        <select value={selected.dateFormat ?? 'long'} onChange={e => patch(selected.key, { dateFormat: e.target.value as LayoutField['dateFormat'] })} className="input input-sm">
                          <option value="long">18 July 2026</option><option value="short">18/07/2026</option><option value="iso">2026-07-18</option>
                        </select>
                      </label>
                    )}
                  </>
                )}
                <label className="flex items-center gap-1"><input type="checkbox" checked={selected.visible !== false} onChange={e => patch(selected.key, { visible: e.target.checked })} /> Show this field</label>
                <button onClick={() => { setFields(fields.filter(f => f.key !== selected.key)); setSel(null) }} className="text-red-600 hover:underline text-left">Remove field</button>
              </div>
            ) : <p className="text-xs text-ink-faint">Select a field on the design to style it.</p>}
          </div>
        </div>
      ) : <p className="text-sm text-ink-muted">Upload your letterhead or page design above to start.</p>}
    </div>
  )
}
