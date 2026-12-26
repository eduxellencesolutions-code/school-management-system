import { createClient } from '@/lib/supabase/client'
import type { CertDoc } from './CertificatePdf'
import type { TemplateLayout } from './certificateFields'
import type { TplAssets } from './TemplatePdf'

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise(resolve => {
    const fr = new FileReader()
    fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : null)
    fr.onerror = () => resolve(null)
    fr.readAsDataURL(blob)
  })
}

export async function readPdfFirstPage(bytes: ArrayBuffer): Promise<{ dataUrl: string; width: number; height: number }> {
  const url = '/pdfjs/pdf.min.mjs'
  const mod: any = await import(/* webpackIgnore: true */ url)
  mod.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs'
  const task = mod.getDocument({ data: new Uint8Array(bytes.slice(0)) })
  const pdfDoc = await task.promise
  const page = await pdfDoc.getPage(1)
  const base = page.getViewport({ scale: 1 })
  const vp = page.getViewport({ scale: 2 })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(vp.width)
  canvas.height = Math.floor(vp.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')
  await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise
  return { dataUrl: canvas.toDataURL('image/png'), width: base.width, height: base.height }
}

interface Args {
  doc: CertDoc
  layout: TemplateLayout
  bgBytes: Uint8Array | null
  bgMime: string | null
  assets: TplAssets
  preview: boolean
}

export async function renderTemplatedPdf(a: Args): Promise<Blob> {
  const [{ pdf }, { TemplatedCertificate }] = await Promise.all([import('@react-pdf/renderer'), import('./TemplatePdf')])
  const isPdf = a.bgMime === 'application/pdf'
  let bg: string | null = null
  if (!isPdf && a.bgBytes) bg = await blobToDataUrl(new Blob([a.bgBytes as unknown as BlobPart], { type: a.bgMime ?? 'image/png' }))
  const overlay = await pdf(<TemplatedCertificate doc={a.doc} layout={a.layout} bg={bg} assets={a.assets} preview={a.preview} />).toBlob()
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

export async function renderTemplated(doc: CertDoc, assets: TplAssets, preview: boolean): Promise<Blob> {
  const tpl = doc.snapshot?.template
  const layout = tpl?.layout as TemplateLayout
  let bytes: Uint8Array | null = null
  if (tpl?.background_path) {
    const supabase = createClient() as any
    const { data } = await supabase.storage.from('document-templates').createSignedUrl(tpl.background_path, 120)
    if (data?.signedUrl) {
      const res = await fetch(data.signedUrl)
      if (res.ok) bytes = new Uint8Array(await res.arrayBuffer())
    }
  }
  return renderTemplatedPdf({ doc, layout, bgBytes: bytes, bgMime: tpl?.background_mime ?? null, assets, preview })
}
