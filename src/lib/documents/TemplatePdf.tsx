import { Document, Page, Text, View, Image } from '@react-pdf/renderer'
import type { CertDoc } from './CertificatePdf'
import { FIELD_DEFS, fitFontSize, pdfFont, textValue, type TemplateLayout } from './certificateFields'

export interface TplAssets {
  qr: string | null
  logo: string | null
  sigs: (string | null)[]
  seal: string | null
}

function imageFor(key: string, a: TplAssets): string | null {
  if (key === 'logo') return a.logo
  if (key === 'seal') return a.seal
  if (key === 'verification_qr') return a.qr
  const m = /^signature_(\d)$/.exec(key)
  return m ? (a.sigs[Number(m[1]) - 1] ?? null) : null
}

export function TemplatedCertificate({ doc, layout, bg, assets, preview }: { doc: CertDoc; layout: TemplateLayout; bg: string | null; assets: TplAssets; preview?: boolean }) {
  const W = layout.page.width
  const H = layout.page.height
  const snap = doc.snapshot ?? {}
  const mark = preview ? 'PREVIEW' : doc.status === 'revoked' ? 'REVOKED' : doc.status === 'superseded' ? 'SUPERSEDED' : null
  return (
    <Document title={`${snap.title ?? 'Certificate'} - ${snap.name ?? ''}`} subject={`Reference ${doc.reference}`} author={snap.institution ?? 'Eduxellence Results'}>
      <Page size={[W, H]} style={{ padding: 0 }}>
        {bg ? <Image src={bg} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} /> : null}
        {layout.fields.filter(f => f.visible !== false).map((f, i) => {
          const def = FIELD_DEFS.find(d => d.key === f.key)
          const left = (f.x / 100) * W
          const top = (f.y / 100) * H
          const w = (f.w / 100) * W
          const h = (f.h / 100) * H
          if (def?.type === 'image') {
            const src = imageFor(f.key, assets)
            return src ? <Image key={i} src={src} style={{ position: 'absolute', left, top, width: w, height: h, objectFit: 'contain' }} /> : null
          }
          const text = `${f.prefix ?? ''}${textValue(f.key, snap, doc, f)}`
          if (!text.trim()) return null
          const lh = f.lineHeight ?? 1.2
          const fs = fitFontSize(text, f.fontSize ?? 14, w, h, Boolean(def?.multiline), lh, f.fontFamily)
          return (
            <View key={i} style={{ position: 'absolute', left, top, width: w, height: h, justifyContent: def?.multiline ? 'flex-start' : 'center' }}>
              <Text style={{ fontFamily: pdfFont(f.fontFamily, f.bold, f.italic), fontSize: fs, color: f.color ?? '#111111', textAlign: f.align ?? 'left', lineHeight: lh }}>{text}</Text>
            </View>
          )
        })}
        {mark ? <Text style={{ position: 'absolute', top: H * 0.4, left: W * 0.12, fontSize: Math.min(W, H) * 0.16, color: '#F1D5D5', transform: 'rotate(-25deg)', fontFamily: 'Helvetica-Bold' }}>{mark}</Text> : null}
      </Page>
    </Document>
  )
}
