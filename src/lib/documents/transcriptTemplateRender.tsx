import { loadOrgPdfLabels } from '@/lib/pdf/pdfLabels'
import { createClient } from '@/lib/supabase/client'
import type { CertDoc } from './CertificatePdf'
import type { TranscriptLayout } from './transcriptFields'
import type { TTAssets } from './TemplatePdfTranscript'

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise(resolve => {
    const fr = new FileReader()
    fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : null)
    fr.onerror = () => resolve(null)
    fr.readAsDataURL(blob)
  })
}

interface Args { doc: CertDoc; layout: TranscriptLayout; bgBytes: Uint8Array | null; bgMime: string | null; assets: TTAssets; preview: boolean; verifyHost: string }

export async function renderTemplatedTranscriptPdf(a: Args): Promise<Blob> {
  const [{ pdf }, { TemplatedTranscript }] = await Promise.all([import('@react-pdf/renderer'), import('./TemplatePdfTranscript')])
  const isPdf = a.bgMime === 'application/pdf'
  let bg: string | null = null
  if (!isPdf && a.bgBytes) bg = await blobToDataUrl(new Blob([a.bgBytes as unknown as BlobPart], { type: a.bgMime ?? 'image/png' }))
  const overlay = await pdf(<TemplatedTranscript doc={a.doc} layout={a.layout} bg={bg} assets={a.assets} preview={a.preview} verifyHost={a.verifyHost} labels={await loadOrgPdfLabels()} />).toBlob()
  if (!isPdf || !a.bgBytes) return overlay
  const { PDFDocument } = await import('pdf-lib')
  const out = await PDFDocument.create()
  const [bgPage] = await out.embedPdf(a.bgBytes, [0])
  const overlayPages = await out.embedPdf(new Uint8Array(await overlay.arrayBuffer()))
  for (const p of overlayPages) {
    const page = out.addPage([bgPage.width, bgPage.height])
    page.drawPage(bgPage, { x: 0, y: 0, width: bgPage.width, height: bgPage.height })
    page.drawPage(p, { x: 0, y: 0, width: bgPage.width, height: bgPage.height })
  }
  const saved = await out.save()
  return new Blob([saved as unknown as BlobPart], { type: 'application/pdf' })
}

export async function renderTemplatedTranscript(doc: CertDoc, assets: TTAssets, preview: boolean): Promise<Blob> {
  const tpl = doc.snapshot?.template
  const layout = tpl?.layout as TranscriptLayout
  let bytes: Uint8Array | null = null
  if (tpl?.background_path) {
    const supabase = createClient() as any
    const { data } = await supabase.storage.from('document-templates').createSignedUrl(tpl.background_path, 120)
    if (data?.signedUrl) {
      const res = await fetch(data.signedUrl)
      if (res.ok) bytes = new Uint8Array(await res.arrayBuffer())
    }
  }
  return renderTemplatedTranscriptPdf({ doc, layout, bgBytes: bytes, bgMime: tpl?.background_mime ?? null, assets, preview, verifyHost: window.location.origin })
}
