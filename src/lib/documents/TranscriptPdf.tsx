import { PDF_EN, type PdfLabels } from '@/lib/pdf/pdfLabels'
import { Document, Page, Text, View, Image } from '@react-pdf/renderer'
import type { CertDoc } from './CertificatePdf'

interface Props {
  doc: CertDoc
  qr: string | null
  logo: string | null
  sigs: (string | null)[]
  seal?: string | null
  preview?: boolean
  verifyHost: string
}

const INK = '#0D1117'
const MUTED = '#5A6472'
const LINE = '#D8D4CC'
const SOFT = '#F3F5FA'
const BLUE = '#153a88'

const n = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '-'
  const x = Number(v)
  if (!Number.isFinite(x)) return String(v)
  return Number.isInteger(x) ? String(x) : x.toFixed(1)
}
let DATE_LOCALE = 'en-GB'
const dt = (v: unknown): string => (v ? new Date(String(v)).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : '')

const LABELS: Record<string, { title: string; mark: string | null }> = {
  official: { title: 'officialTitle', mark: null },
  student_copy: { title: 'studentCopyTitle', mark: 'markStudentCopy' },
  provisional: { title: 'provisionalTitle', mark: 'markProvisional' },
}

const th = { fontSize: 7.5, fontFamily: 'Helvetica-Bold' } as const

export function TranscriptPdf({ doc, qr, logo, sigs, seal, preview, verifyHost, labels }: Props & { labels?: Partial<PdfLabels> }) {
  const PL = { ...PDF_EN, ...(labels ?? {}) }
  DATE_LOCALE = PL.dateLocale || 'en-GB'
  const s = doc.snapshot ?? {}
  const lab = LABELS[String(s.label)] ?? LABELS.official
  const terms: any[] = Array.isArray(s.terms) ? s.terms : []
  const hist: any[] = Array.isArray(s.history) ? s.history : []
  const missing: any[] = Array.isArray(s.missing_terms) ? s.missing_terms : []
  const signatories: any[] = Array.isArray(s.signatories) ? s.signatories.slice(0, 4) : []
  const markKey = preview ? 'markPreview' : doc.status === 'revoked' ? 'markRevoked' : doc.status === 'superseded' ? 'markSuperseded' : lab.mark
  const plr = PL as Record<string, string>
  const mark = markKey ? (plr[markKey] ?? '').toUpperCase() : null
  const titleText = (plr[lab.title] ?? lab.title).toUpperCase()
  const grad = s.graduation as any

  return (
    <Document title={`${titleText} - ${s.name ?? ''}`} subject={`${PL.reference} ${doc.reference}`} author={s.institution ?? 'Eduxellence Results'}>
      <Page size="A4" style={{ paddingTop: 58, paddingBottom: 54, paddingHorizontal: 34, fontFamily: 'Helvetica', fontSize: 9, color: INK }}>
        {mark ? <Text fixed style={{ position: 'absolute', top: 340, left: 70, fontSize: 80, color: '#F1D5D5', transform: 'rotate(-30deg)', fontFamily: 'Helvetica-Bold' }}>{mark}</Text> : null}

        <View fixed style={{ position: 'absolute', top: 20, left: 34, right: 34, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: MUTED, borderBottomWidth: 0.5, borderBottomColor: LINE, paddingBottom: 3 }}>
          <Text>{s.institution ?? ''}</Text>
          <Text>{s.name ?? ''}</Text>
          <Text>{doc.reference}</Text>
        </View>
        <Text fixed style={{ position: 'absolute', bottom: 24, left: 34, right: 34, fontSize: 7, color: MUTED, textAlign: 'center' }}
          render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />

        <View style={{ alignItems: 'center', borderBottomWidth: 2, borderBottomColor: BLUE, paddingBottom: 8, marginBottom: 10 }}>
          {logo ? <Image src={logo} style={{ height: 44, marginBottom: 4, objectFit: 'contain' }} /> : null}
          <Text style={{ fontSize: 16, fontFamily: 'Helvetica-Bold', textAlign: 'center' }}>{s.institution ?? ''}</Text>
          {s.address ? <Text style={{ fontSize: 8, color: MUTED, textAlign: 'center', marginTop: 2 }}>{s.address}</Text> : null}
        </View>
        <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold', textAlign: 'center', backgroundColor: SOFT, paddingVertical: 5, marginBottom: 10 }}>{titleText}</Text>

        <View style={{ borderWidth: 1, borderColor: LINE, borderRadius: 3, padding: 8, marginBottom: 10, flexDirection: 'row', flexWrap: 'wrap' }}>
          {[
            ['Student', s.name], ['Admission number', s.admission_number], ['Date of birth', dt(s.date_of_birth)],
            ['Date of admission', dt(s.enrollment_date)], ['Class', s.class], ['Status', grad ? `Graduated ${dt(grad.graduated_on)}` : (s.learner_status ?? '')],
          ].map(([k, v], i) => (
            <View key={i} style={{ width: '50%', marginBottom: 4 }}>
              <Text style={{ fontSize: 7, color: MUTED, fontFamily: 'Helvetica-Bold' }}>{String(k)}</Text>
              <Text style={{ fontSize: 9.5 }}>{v ? String(v) : '-'}</Text>
            </View>
          ))}
        </View>

        {hist.length > 0 ? (
          <View wrap={false} style={{ marginBottom: 10 }}>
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

        {terms.map((t, i) => {
          const subs: any[] = Array.isArray(t.subjects) ? t.subjects : []
          return (
            <View key={i} wrap={subs.length > 26} style={{ marginBottom: 10 }}>
              <View wrap={false} style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: BLUE, paddingVertical: 4, paddingHorizontal: 6 }}>
                <Text style={{ color: '#FFFFFF', fontFamily: 'Helvetica-Bold', fontSize: 8.5 }}>{t.session_name ?? ''} - {t.term_name ?? ''} - {t.class_name ?? ''}</Text>
                <Text style={{ color: '#FFFFFF', fontFamily: 'Helvetica-Bold', fontSize: 8.5 }}>
                  Average {n(t.average)}{t.position ? `   |   Position ${n(t.position)}${t.class_size ? ' of ' + t.class_size : ''}` : ''}
                </Text>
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
                <Text style={{ fontSize: 8, fontFamily: 'Helvetica-Bold' }}>Total {n(t.overall_total)}  |  Percentage {n(t.percentage)}  |  Grade {t.grade ?? '-'}</Text>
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
                <View key={i} style={{ alignItems: 'center', width: 120 }}>
                  {sigs[i] ? <Image src={sigs[i] as string} style={{ height: 28, objectFit: 'contain' }} /> : <View style={{ height: 28 }} />}
                  <View style={{ borderTopWidth: 0.8, borderTopColor: '#333333', width: 110, marginTop: 2 }} />
                  <Text style={{ fontSize: 8.5, fontFamily: 'Helvetica-Bold', marginTop: 2, textAlign: 'center' }}>{sg.name ?? ''}</Text>
                  <Text style={{ fontSize: 7.5, color: MUTED, textAlign: 'center' }}>{sg.title || sg.role || ''}</Text>
                </View>
              ))}
            </View>
            {seal ? <Image src={seal} style={{ width: 62, height: 62, objectFit: 'contain', marginHorizontal: 8 }} /> : null}
            <View style={{ width: 150, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
              <View style={{ marginRight: 6 }}>
                {s.serial_number && s.serial_number !== 'PREVIEW' ? <Text style={{ fontSize: 7.5 }}>No. {s.serial_number}</Text> : null}
                <Text style={{ fontSize: 6.5, color: MUTED, marginTop: 1 }}>Ref {doc.reference}</Text>
                <Text style={{ fontSize: 6.5, color: MUTED }}>Verify: {verifyHost}/verify/document</Text>
                <Text style={{ fontSize: 6.5, color: MUTED }}>Issued {dt(doc.issued_at)}</Text>
              </View>
              {qr ? <Image src={qr} style={{ width: 54, height: 54 }} /> : null}
            </View>
          </View>
        </View>
      </Page>
    </Document>
  )
}
