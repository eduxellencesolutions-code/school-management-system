const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')
const rep = (s, a, b, f) => { if (!s.includes(a)) { console.log('  NOT FOUND in', f, ':', a.slice(0, 70)); return s } return s.split(a).join(b) }

const NEW = {
  studentCopyTitle: "Student copy - academic transcript", provisionalTitle: "Provisional academic transcript",
  markStudentCopy: "Student copy", markProvisional: "Provisional", markPreview: "Preview", markRevoked: "Revoked", markSuperseded: "Superseded",
  reference: "Reference", certify: "This is to certify that", officialSeal: "Official seal"
}
const jp = 'src/lib/pdf/pdfLabels.en.json'
wr(jp, JSON.stringify({ ...JSON.parse(rd(jp)), ...NEW }, null, 2) + '\n')
const mp = 'messages/en.json'
const m = JSON.parse(rd(mp).replace(/^\uFEFF/, ''))
m.auto = m.auto || {}
m.auto.pdf = { ...(m.auto.pdf || {}), ...NEW }
wr(mp, JSON.stringify(m, null, 2) + '\n')

let f = 'src/lib/documents/TranscriptPdf.tsx'
let s = rd(f)
if (s.includes('titleText')) console.log('SKIP (done):', f)
else {
  s = rep(s, "title: 'OFFICIAL ACADEMIC TRANSCRIPT', mark: null", "title: 'officialTitle', mark: null", f)
  s = rep(s, "title: 'STUDENT COPY - ACADEMIC TRANSCRIPT', mark: 'STUDENT COPY'", "title: 'studentCopyTitle', mark: 'markStudentCopy'", f)
  s = rep(s, "title: 'PROVISIONAL ACADEMIC TRANSCRIPT', mark: 'PROVISIONAL'", "title: 'provisionalTitle', mark: 'markProvisional'", f)
  s = rep(s, "const mark = preview ? 'PREVIEW' : doc.status === 'revoked' ? 'REVOKED' : doc.status === 'superseded' ? 'SUPERSEDED' : lab.mark",
    "const markKey = preview ? 'markPreview' : doc.status === 'revoked' ? 'markRevoked' : doc.status === 'superseded' ? 'markSuperseded' : lab.mark\n  const plr = PL as Record<string, string>\n  const mark = markKey ? (plr[markKey] ?? '').toUpperCase() : null\n  const titleText = (plr[lab.title] ?? lab.title).toUpperCase()", f)
  s = rep(s, "title={`${lab.title} - ${s.name ?? ''}`} subject={`Reference ${doc.reference}`}", "title={`${titleText} - ${s.name ?? ''}`} subject={`${PL.reference} ${doc.reference}`}", f)
  s = rep(s, "{lab.title}</Text>", "{titleText}</Text>", f)
  wr(f, s)
  console.log('edited', f)
}

f = 'src/lib/documents/CertificatePdf.tsx'
s = rd(f)
if (s.includes('pdfLabels')) console.log('SKIP (done):', f)
else {
  const re = /export function CertificatePdf\(\{\s*([^}]*?)\s*\}:\s*([^\n]*?)\)\s*\{/
  const mm = s.match(re)
  if (!mm) console.log('  CertificatePdf signature not matched - send me that line')
  else {
    s = s.replace(re, () => `export function CertificatePdf({ ${mm[1]}, labels }: ${mm[2]} & { labels?: Partial<PdfLabels> }) {\n  const PL = { ...PDF_EN, ...(labels ?? {}) }`)
    s = s.replace(/^import /m, "import { PDF_EN, type PdfLabels } from '@/lib/pdf/pdfLabels'\nimport ")
    s = rep(s, '>This is to certify that</Text>', '>{PL.certify}</Text>', f)
    s = rep(s, '>OFFICIAL SEAL</Text>', '>{PL.officialSeal.toUpperCase()}</Text>', f)
    wr(f, s)
    console.log('edited', f)
  }
}

f = 'src/lib/documents/certificateFiles.tsx'
s = rd(f)
const a = '<CertificatePdf doc={doc} qr={qr} logo={logo} sigs={sigs} seal={seal} preview={preview} verifyHost={origin} />'
if (s.includes(a)) { wr(f, s.split(a).join(a.replace(' />', ' labels={await loadPdfLabels()} />'))); console.log('wired', f) } else console.log('  NOT FOUND CertificatePdf call in', f)