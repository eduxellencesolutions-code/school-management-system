import { PDF_EN, type PdfLabels } from '@/lib/pdf/pdfLabels'
import { Document, Page, Text, View, Image } from '@react-pdf/renderer'
import type { CertDoc } from './CertificatePdf'
import { fitFontSize, pdfFont } from './certificateFields'
import { TRANSCRIPT_FIELD_DEFS, TRANSCRIPT_LABELS, transcriptText, type TranscriptLayout } from './transcriptFields'

export interface TTAssets { qr: string | null; logo: string | null; sigs: (string | null)[]; seal: string | null }

const INK = '#0D1117'
const MUTED = '#5A6472'
const LINE = '#D8D4CC'
const SOFT = '#F3F5FA'
const BLUE = '#153a88'
const th = { fontSize: 7.5, fontFamily: 'Helvetica-Bold' } as const

const n = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '-'
  const x = Number(v)
  if (!Number.isFinite(x)) return String(v)
  return Number.isInteger(x) ? String(x) : x.toFixed(1)
}
let DATE_LOCALE = 'en-GB'
const dt = (v: unknown): string => (v ? new Date(String(v)).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : '')

export function TemplatedTranscript({ doc, layout, bg, assets, preview, verifyHost, labels }: { doc: CertDoc; layout: TranscriptLayout; bg: string | null; assets: TTAssets; preview: boolean; verifyHost: string; labels?: Partial<PdfLabels> }) {
  const PL = { ...PDF_EN, ...(labels ?? {}) }
  DATE_LOCALE = PL.dateLocale || 'en-GB'
  const W = layout.page.width
  const H = layout.page.height
  const t = layout.table
  const s: any = doc.snapshot ?? {}
  const lab = TRANSCRIPT_LABELS[String(s.label)] ?? TRANSCRIPT_LABELS.official
  const terms: any[] = Array.isArray(s.terms) ? s.terms : []
  const hist: any[] = Array.isArray(s.history) ? s.history : []
  const missing: any[] = Array.isArray(s.missing_terms) ? s.missing_terms : []
  const signatories: any[] = Array.isArray(s.signatories) ? s.signatories.slice(0, 4) : []
  const mark = preview ? 'PREVIEW' : doc.status === 'revoked' ? 'REVOKED' : doc.status === 'superseded' ? 'SUPERSEDED' : lab.mark
  const padTop = (t.cont_top / 100) * H
  const spacer = Math.max(0, ((t.first_top - t.cont_top) / 100) * H)
  const abs = (f: any) => ({ position: 'absolute' as const, left: (f.x / 100) * W, top: (f.y / 100) * H, width: (f.w / 100) * W, height: (f.h / 100) * H })

  return (
    <Document title={`${lab.title} - ${s.name ?? ''}`} subject={`Reference ${doc.reference}`} author={s.institution ?? 'Eduxellence Results'}>
      <Page size={[W, H]} style={{ paddingTop: padTop, paddingBottom: (t.bottom_margin / 100) * H, paddingLeft: (t.x / 100) * W, paddingRight: W - ((t.x + t.w) / 100) * W, fontFamily: 'Helvetica', fontSize: t.font_size ?? 9, color: INK }}>
        {bg ? <Image fixed src={bg} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} /> : null}
        {mark ? <Text fixed style={{ position: 'absolute', top: H * 0.4, left: W * 0.12, fontSize: Math.min(W, H) * 0.14, color: '#F1D5D5', transform: 'rotate(-30deg)', fontFamily: 'Helvetica-Bold' }}>{mark}</Text> : null}

        {layout.fields.filter(f => f.visible !== false).map((f, i) => {
          const def = TRANSCRIPT_FIELD_DEFS.find(d => d.key === f.key)
          if (!def) return null
          const w = (f.w / 100) * W
          const h = (f.h / 100) * H
          const style = { fontFamily: pdfFont(f.fontFamily, f.bold, f.italic), color: f.color ?? '#111111', textAlign: f.align ?? 'left', lineHeight: f.lineHeight ?? 1.2 } as const
          if (def.type === 'image') return f.key === 'logo' && assets.logo ? <Image key={i} src={assets.logo} style={{ ...abs(f), objectFit: 'contain' }} /> : null
          if (f.key === 'page_number') {
            return <View key={i} fixed style={{ ...abs(f), justifyContent: 'center' }}><Text style={{ ...style, fontSize: f.fontSize ?? 8 }} render={({ pageNumber, totalPages }) => `${f.prefix ?? 'Page '}${pageNumber} of ${totalPages}`} /></View>
          }
          if (f.key === 'running_header') {
            return <View key={i} fixed style={{ ...abs(f), justifyContent: 'center' }}><Text style={{ ...style, fontSize: f.fontSize ?? 8 }} render={({ pageNumber }) => (pageNumber > 1 ? transcriptText('running_header', s, doc, f) : '')} /></View>
          }
          const text = `${f.prefix ?? ''}${transcriptText(f.key, s, doc, f)}`
          if (!text.trim()) return null
          const fs = fitFontSize(text, f.fontSize ?? 11, w, h, false, f.lineHeight ?? 1.2, f.fontFamily)
          return <View key={i} style={{ ...abs(f), justifyContent: 'center' }}><Text style={{ ...style, fontSize: fs }}>{text}</Text></View>
        })}

        {spacer > 0 ? <View style={{ height: spacer }} /> : null}

        {hist.length > 0 ? (
          <View wrap={false} style={{ marginBottom: 8 }}>
            <Text style={{ fontSize: 9, fontFamily: 'Helvetica-Bold', marginBottom: 3 }}>{PL.classHistory}</Text>
            <View style={{ flexDirection: 'row', backgroundColor: SOFT, paddingVertical: 3, paddingHorizontal: 4 }}>
              <Text style={[th, { width: '22%' }]}>{PL.session}</Text><Text style={[th, { width: '18%' }]}>{PL.term}</Text><Text style={[th, { width: '22%' }]}>{PL.classLabel}</Text>
              <Text style={[th, { width: '12%' }]}>{PL.average}</Text><Text style={[th, { width: '10%' }]}>{PL.position}</Text><Text style={[th, { width: '16%' }]}>{PL.outcome}</Text>
            </View>
            {hist.map((h, i) => (
              <View key={i} style={{ flexDirection: 'row', paddingVertical: 2.5, paddingHorizontal: 4, borderBottomWidth: 0.5, borderBottomColor: LINE }}>
                <Text style={{ width: '22%' }}>{h.session ?? '-'}</Text><Text style={{ width: '18%' }}>{h.term ?? '-'}</Text><Text style={{ width: '22%' }}>{h.class ?? '-'}</Text>
                <Text style={{ width: '12%' }}>{n(h.average)}</Text><Text style={{ width: '10%' }}>{n(h.position)}</Text>
                <Text style={{ width: '16%' }}>{h.status ?? ''}{h.promoted_to ? ` to ${h.promoted_to}` : ''}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {terms.map((tm, i) => {
          const subs: any[] = Array.isArray(tm.subjects) ? tm.subjects : []
          return (
            <View key={i} wrap={subs.length > 14} style={{ marginBottom: 8 }}>
              <View wrap={false} style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: BLUE, paddingVertical: 4, paddingHorizontal: 6 }}>
                <Text style={{ color: '#FFFFFF', fontFamily: 'Helvetica-Bold', fontSize: 8.5 }}>{tm.session_name ?? ''} - {tm.term_name ?? ''} - {tm.class_name ?? ''}</Text>
                <Text style={{ color: '#FFFFFF', fontFamily: 'Helvetica-Bold', fontSize: 8.5 }}>Average {n(tm.average)}{tm.position ? `   |   Position ${n(tm.position)}${tm.class_size ? ' of ' + tm.class_size : ''}` : ''}</Text>
              </View>
              <View wrap={false} style={{ flexDirection: 'row', backgroundColor: SOFT, paddingVertical: 3, paddingHorizontal: 4 }}>
                <Text style={[th, { width: '34%' }]}>{PL.subject}</Text><Text style={[th, { width: '11%', textAlign: 'center' }]}>{PL.total}</Text>
                <Text style={[th, { width: '11%', textAlign: 'center' }]}>{PL.outOf}</Text><Text style={[th, { width: '11%', textAlign: 'center' }]}>%</Text>
                <Text style={[th, { width: '10%', textAlign: 'center' }]}>{PL.grade}</Text><Text style={[th, { width: '23%' }]}>{PL.remark}</Text>
              </View>
              {subs.map((x, j) => (
                <View key={j} wrap={false} style={{ flexDirection: 'row', paddingVertical: 2.5, paddingHorizontal: 4, borderBottomWidth: 0.5, borderBottomColor: LINE }}>
                  <Text style={{ width: '34%' }}>{x.name ?? ''}</Text><Text style={{ width: '11%', textAlign: 'center' }}>{n(x.total)}</Text>
                  <Text style={{ width: '11%', textAlign: 'center' }}>{n(x.max_score)}</Text><Text style={{ width: '11%', textAlign: 'center' }}>{n(x.percentage)}</Text>
                  <Text style={{ width: '10%', textAlign: 'center' }}>{x.grade ?? '-'}</Text><Text style={{ width: '23%' }}>{x.remark ?? ''}</Text>
                </View>
              ))}
              <View wrap={false} style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingVertical: 3, paddingHorizontal: 6, backgroundColor: SOFT }}>
                <Text style={{ fontSize: 8, fontFamily: 'Helvetica-Bold' }}>Total {n(tm.overall_total)}  |  Percentage {n(tm.percentage)}  |  Grade {tm.grade ?? '-'}</Text>
              </View>
            </View>
          )
        })}

        {missing.length > 0 ? (
          <Text style={{ fontSize: 8, color: '#8a4b00', marginBottom: 8 }}>
            Results not yet published for: {missing.map((m: any) => `${m.session ?? ''} ${m.term ?? ''}`.trim()).join('; ')}. This document does not include them.
          </Text>
        ) : null}

        <View wrap={false} style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: LINE, paddingTop: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View style={{ flex: 3, flexDirection: 'row', justifyContent: 'space-around' }}>
              {signatories.map((sg, i) => (
                <View key={i} style={{ alignItems: 'center', width: 110 }}>
                  {assets.sigs[i] ? <Image src={assets.sigs[i] as string} style={{ height: 28, objectFit: 'contain' }} /> : <View style={{ height: 28 }} />}
                  <View style={{ borderTopWidth: 0.8, borderTopColor: '#333333', width: 100, marginTop: 2 }} />
                  <Text style={{ fontSize: 8.5, fontFamily: 'Helvetica-Bold', marginTop: 2, textAlign: 'center' }}>{sg.name ?? ''}</Text>
                  <Text style={{ fontSize: 7.5, color: MUTED, textAlign: 'center' }}>{sg.title || sg.role || ''}</Text>
                </View>
              ))}
            </View>
            {assets.seal ? <Image src={assets.seal} style={{ width: 56, height: 56, objectFit: 'contain', marginHorizontal: 8 }} /> : null}
            <View style={{ width: 140, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
              <View style={{ marginRight: 6 }}>
                {s.serial_number && s.serial_number !== 'PREVIEW' ? <Text style={{ fontSize: 7.5 }}>No. {s.serial_number}</Text> : null}
                <Text style={{ fontSize: 6.5, color: MUTED, marginTop: 1 }}>Ref {doc.reference}</Text>
                <Text style={{ fontSize: 6.5, color: MUTED }}>Verify: {verifyHost}/verify/document</Text>
                <Text style={{ fontSize: 6.5, color: MUTED }}>Issued {dt(doc.issued_at)}</Text>
              </View>
              {assets.qr ? <Image src={assets.qr} style={{ width: 50, height: 50 }} /> : null}
            </View>
          </View>
        </View>
      </Page>
    </Document>
  )
}
