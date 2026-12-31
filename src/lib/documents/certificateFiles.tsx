import { loadOrgPdfLabels } from '@/lib/pdf/pdfLabels'
import { flushSync } from 'react-dom'
import { saveAs } from 'file-saver'
import { createClient } from '@/lib/supabase/client'
import type { CertDoc } from './CertificatePdf'

export async function qrDataUrl(text: string): Promise<string | null> {
  try {
    const [{ createRoot }, { QRCodeCanvas }] = await Promise.all([import('react-dom/client'), import('qrcode.react')])
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;left:-9999px;top:0;'
    document.body.appendChild(host)
    const root = createRoot(host)
    flushSync(() => root.render(<QRCodeCanvas value={text} size={240} marginSize={2} />))
    await new Promise(resolve => setTimeout(resolve, 150))
    const canvas = host.querySelector('canvas')
    const url = canvas ? canvas.toDataURL('image/png') : null
    root.unmount()
    host.remove()
    return url
  } catch {
    return null
  }
}

async function toDataUrl(url: unknown): Promise<string | null> {
  if (typeof url !== 'string' || !url) return null
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    if (!blob.type.startsWith('image/')) return null
    return await new Promise<string | null>(resolve => {
      const fr = new FileReader()
      fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : null)
      fr.onerror = () => resolve(null)
      fr.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function resolveSig(x: any): Promise<string | null> {
  if (x?.signature_path) return signedImage(x.signature_path)
  if (x?.principal_fallback) {
    try {
      const res = await fetch('/api/documents/principal-signature')
      if (res.ok) { const j = await res.json(); return toDataUrl(j?.signatureUrl) }
    } catch { return null }
    return null
  }
  return toDataUrl(x?.signature_url)
}

async function signedImage(path: unknown): Promise<string | null> {
  if (typeof path !== 'string' || !path) return null
  const supabase = createClient() as any
  const { data } = await supabase.storage.from('document-assets').createSignedUrl(path, 120)
  return toDataUrl(data?.signedUrl)
}

export async function renderCertificateBlob(doc: CertDoc, preview = false): Promise<Blob> {
  const origin = window.location.origin
  const snap = doc.snapshot ?? {}
  const [qr, logo] = await Promise.all([
    preview ? Promise.resolve(null) : qrDataUrl(`${origin}/verify/document?ref=${encodeURIComponent(doc.reference)}`),
    toDataUrl(snap.logo_url),
  ])
  const sigs = await Promise.all((Array.isArray(snap.signatories) ? snap.signatories.slice(0, 4) : []).map((x: any) => resolveSig(x)))
  const seal = await signedImage(snap.seal_path)
  if (snap.template && snap.template.layout && snap.doc_kind === 'transcript') {
    try {
      const { renderTemplatedTranscript } = await import('./transcriptTemplateRender')
      return await renderTemplatedTranscript(doc, { qr, logo, sigs, seal }, preview)
    } catch { /* fall back to the built-in transcript layout */ }
  }
  if (snap.template && snap.template.layout && snap.doc_kind !== 'transcript') {
    const { renderTemplated } = await import('./templateRender')
    return renderTemplated(doc, { qr, logo, sigs, seal }, preview)
  }
  const { pdf } = await import('@react-pdf/renderer')
  if (snap.doc_kind === 'transcript') {
    const { TranscriptPdf } = await import('./TranscriptPdf')
    return pdf(<TranscriptPdf doc={doc} qr={qr} logo={logo} sigs={sigs} seal={seal} preview={preview} verifyHost={origin} labels={await loadOrgPdfLabels()} />).toBlob()
  }
  const { CertificatePdf } = await import('./CertificatePdf')
  return pdf(<CertificatePdf doc={doc} qr={qr} logo={logo} sigs={sigs} seal={seal} preview={preview} verifyHost={origin} labels={await loadOrgPdfLabels()} />).toBlob()
}

export async function storeIssuedPdf(docId: string, blob: Blob): Promise<boolean> {
  const supabase = createClient() as any
  const { data: scope } = await supabase.rpc('my_document_scope')
  if (!scope) return false
  const path = `${scope}/${docId}.pdf`
  const up = await supabase.storage.from('issued-documents').upload(path, blob, { contentType: 'application/pdf', upsert: false })
  if (up.error && !String(up.error.message).toLowerCase().includes('exist')) return false
  const { error } = await supabase.rpc('attach_document_pdf', { p_document_id: docId, p_path: path })
  return !error
}

export async function storeAfterIssue(docId: string): Promise<boolean> {
  const supabase = createClient() as any
  const { data } = await supabase.rpc('get_document', { p_document_id: docId })
  if (!data) return false
  const blob = await renderCertificateBlob({ reference: data.reference, status: data.status, issued_at: data.issued_at, snapshot: data.snapshot })
  return storeIssuedPdf(docId, blob)
}

export async function downloadCertificate(doc: CertDoc): Promise<void> {
  if (doc.status === 'issued' && doc.pdf_path) {
    const supabase = createClient() as any
    const { data } = await supabase.storage.from('issued-documents').createSignedUrl(doc.pdf_path, 60)
    if (data?.signedUrl) {
      const res = await fetch(data.signedUrl)
      if (res.ok) { saveAs(await res.blob(), `${doc.reference}_${doc.snapshot?.doc_kind === 'transcript' ? 'Transcript' : 'Certificate'}.pdf`); return }
    }
  }
  const blob = await renderCertificateBlob(doc)
  saveAs(blob, `${doc.reference}_${doc.snapshot?.doc_kind === 'transcript' ? 'Transcript' : 'Certificate'}.pdf`)
  if (doc.status === 'issued' && doc.id && !doc.pdf_path) { void storeIssuedPdf(doc.id, blob).catch(() => false) }
}

export async function previewCertificate(doc: CertDoc): Promise<void> {
  const blob = await renderCertificateBlob(doc, true)
  const w = window.open(URL.createObjectURL(blob), '_blank')
  if (!w) saveAs(blob, 'Certificate_Preview.pdf')
}
