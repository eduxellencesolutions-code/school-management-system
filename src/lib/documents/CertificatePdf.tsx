import { PDF_EN, type PdfLabels } from '@/lib/pdf/pdfLabels'
import { Document, Page, Text, View, Image } from '@react-pdf/renderer'
import { designByKey, fillWording } from './certificateDesigns'

export interface CertDoc {
  id?: string
  pdf_path?: string | null
  reference: string
  status: string
  issued_at: string | null
  snapshot: Record<string, any>
}

interface Props {
  doc: CertDoc
  qr: string | null
  logo: string | null
  sigs: (string | null)[]
  seal?: string | null
  preview?: boolean
  verifyHost: string
}

const fmt = (v: unknown): string =>
  v ? new Date(String(v)).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : ''

let DATE_LOCALE = 'en-GB'
export function CertificatePdf({ doc, qr, logo, sigs, seal, preview, verifyHost, labels }: Props & { labels?: Partial<PdfLabels> }) {
  const PL = { ...PDF_EN, ...(labels ?? {}) }
  DATE_LOCALE = PL.dateLocale || 'en-GB'
  const s = doc.snapshot ?? {}
  const design = designByKey(s.design)
  const accent: string = typeof s.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.accent) ? s.accent : design.accent
  const title: string = s.title || design.title
  const wording = fillWording(String(s.wording || design.wording), s)
  const signatories: any[] = Array.isArray(s.signatories) ? s.signatories.slice(0, 4) : []
  const watermark = preview ? 'PREVIEW' : doc.status === 'revoked' ? 'REVOKED' : doc.status === 'superseded' ? 'SUPERSEDED' : null
  const dateLine = s.graduated_on ? fmt(s.graduated_on) : fmt(doc.issued_at)

  return (
    <Document title={`${title} - ${s.name ?? ''}`} subject={`Reference ${doc.reference}`} author={s.institution ?? 'Eduxellence Results'}>
      <Page size="A4" orientation="landscape" style={{ padding: 22, backgroundColor: '#FFFFFF', fontFamily: 'Times-Roman' }}>
        {watermark ? (
          <Text fixed style={{ position: 'absolute', top: 210, left: 150, fontSize: 90, color: '#F1D5D5', transform: 'rotate(-25deg)', fontFamily: 'Helvetica-Bold' }}>{watermark}</Text>
        ) : null}
        <View style={{ flex: 1, borderWidth: 4, borderColor: accent, padding: 5 }}>
          <View style={{ flex: 1, borderWidth: 1, borderColor: accent, paddingVertical: 18, paddingHorizontal: 34, justifyContent: 'space-between' }}>
            <View style={{ alignItems: 'center' }}>
              {logo ? <Image src={logo} style={{ height: 52, marginBottom: 6, objectFit: 'contain' }} /> : null}
              <Text style={{ fontSize: 17, fontFamily: 'Times-Bold', color: accent, textTransform: 'uppercase', textAlign: 'center' }}>{s.institution ?? ''}</Text>
              {s.address ? <Text style={{ fontSize: 8.5, color: '#555555', textAlign: 'center', marginTop: 2 }}>{s.address}</Text> : null}
              {s.motto ? <Text style={{ fontSize: 9, color: '#555555', fontFamily: 'Times-Italic', marginTop: 2 }}>{s.motto}</Text> : null}
            </View>

            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 28, fontFamily: 'Times-Bold', color: '#111111', textAlign: 'center' }}>{title}</Text>
              <View style={{ width: 120, height: 2, backgroundColor: accent, marginVertical: 8 }} />
              <Text style={{ fontSize: 11, color: '#444444' }}>{PL.certify}</Text>
              <Text style={{ fontSize: 27, fontFamily: 'Times-BoldItalic', color: '#111111', marginVertical: 6, textAlign: 'center' }}>{s.name ?? ''}</Text>
              {s.admission_number ? <Text style={{ fontSize: 9.5, color: '#555555' }}>Admission / matriculation number: {s.admission_number}</Text> : null}
              <Text style={{ fontSize: 12.5, color: '#222222', marginTop: 8, textAlign: 'center', lineHeight: 1.5, maxWidth: 560 }}>
                {wording}{s.session ? ` in the ${s.session} academic session` : ''}.
              </Text>
              {s.classification ? <Text style={{ fontSize: 12.5, fontFamily: 'Times-Bold', color: '#111111', marginTop: 6 }}>{s.classification}</Text> : null}
              {s.faculty || s.department ? <Text style={{ fontSize: 9.5, color: '#555555', marginTop: 4, textAlign: 'center' }}>{[s.department, s.faculty].filter(Boolean).join(', ')}</Text> : null}
              {dateLine ? <Text style={{ fontSize: 11, color: '#333333', marginTop: 8 }}>Awarded on {dateLine}</Text> : null}
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View style={{ flex: 3, flexDirection: 'row', justifyContent: 'space-around' }}>
                {signatories.map((sg, i) => (
                  <View key={i} style={{ alignItems: 'center', width: 130 }}>
                    {sigs[i] ? <Image src={sigs[i] as string} style={{ height: 30, objectFit: 'contain' }} /> : <View style={{ height: 30 }} />}
                    <View style={{ borderTopWidth: 0.8, borderTopColor: '#333333', width: 120, marginTop: 2 }} />
                    <Text style={{ fontSize: 9, fontFamily: 'Times-Bold', marginTop: 2, textAlign: 'center' }}>{sg.name ?? ''}</Text>
                    <Text style={{ fontSize: 8, color: '#555555', textAlign: 'center' }}>{sg.title || sg.role || ''}</Text>
                  </View>
                ))}
              </View>
              {seal ? <Image src={seal} style={{ width: 74, height: 74, objectFit: 'contain', marginHorizontal: 12 }} /> : null}
              {seal ? null : <View style={{ width: 70, height: 70, borderRadius: 35, borderWidth: 1, borderColor: accent, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginHorizontal: 12 }}>
                <Text style={{ fontSize: 6.5, color: '#888888', textAlign: 'center' }}>{PL.officialSeal.toUpperCase()}</Text>
              </View>}
              <View style={{ width: 150, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
                <View style={{ marginRight: 6 }}>
                  {s.serial_number && s.serial_number !== 'PREVIEW' ? <Text style={{ fontSize: 7.5, color: '#333333' }}>No. {s.serial_number}</Text> : null}
                  <Text style={{ fontSize: 6.5, color: '#666666', marginTop: 1 }}>Ref {doc.reference}</Text>
                  <Text style={{ fontSize: 6.5, color: '#666666' }}>Verify: {verifyHost}/verify/document</Text>
                </View>
                {qr ? <Image src={qr} style={{ width: 56, height: 56 }} /> : null}
              </View>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  )
}
