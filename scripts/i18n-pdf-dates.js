const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')
const rep = (s, a, b, f) => { if (!s.includes(a)) { console.log('  NOT FOUND in', f, ':', a.slice(0, 70)); return s } return s.split(a).join(b) }
const HOOK = "const PL = { ...PDF_EN, ...(labels ?? {}) }"

let jp = 'src/lib/pdf/pdfLabels.en.json'
const en = JSON.parse(rd(jp)); if (!('dateLocale' in en)) { en.dateLocale = ''; wr(jp, JSON.stringify(en, null, 2) + '\n') }

let f = 'src/lib/pdf/pdfLabels.ts', s = rd(f)
if (!s.includes("dateLocale: 'fr-FR'")) {
  s = rep(s, "if (l === 'fr') return { ...PDF_EN, ...(await import('./pdfLabels.fr.json')).default }", "if (l === 'fr') return { ...PDF_EN, ...(await import('./pdfLabels.fr.json')).default, dateLocale: 'fr-FR' }", f)
  s = rep(s, "if (l === 'es') return { ...PDF_EN, ...(await import('./pdfLabels.es.json')).default }", "if (l === 'es') return { ...PDF_EN, ...(await import('./pdfLabels.es.json')).default, dateLocale: 'es-ES' }", f)
  wr(f, s)
}

const edits = [
  ['src/lib/results/officialTranscriptPdf.tsx', [["toLocaleDateString('en-NG', {", "toLocaleDateString(PL.dateLocale || 'en-NG', {"], ["toLocaleDateString('en-NG')", "toLocaleDateString(PL.dateLocale || 'en-NG')"]]],
  ['src/lib/results/statementPdf.tsx', [["toLocaleString('en-NG')", "toLocaleString(PL.dateLocale || 'en-NG')"], ["toLocaleDateString('en-NG')", "toLocaleDateString(PL.dateLocale || 'en-NG')"]]],
  ['src/lib/documents/TranscriptPdf.tsx', [["const dt = (v: unknown): string => (v ? new Date(String(v)).toLocaleDateString('en-GB',", "let DATE_LOCALE = 'en-GB'\nconst dt = (v: unknown): string => (v ? new Date(String(v)).toLocaleDateString(DATE_LOCALE,"], [HOOK, HOOK + "\n  DATE_LOCALE = PL.dateLocale || 'en-GB'"]]],
  ['src/lib/documents/TemplatePdfTranscript.tsx', [["const dt = (v: unknown): string => (v ? new Date(String(v)).toLocaleDateString('en-GB',", "let DATE_LOCALE = 'en-GB'\nconst dt = (v: unknown): string => (v ? new Date(String(v)).toLocaleDateString(DATE_LOCALE,"], [HOOK, HOOK + "\n  DATE_LOCALE = PL.dateLocale || 'en-GB'"]]],
  ['src/lib/documents/CertificatePdf.tsx', [["toLocaleDateString('en-GB'", "toLocaleDateString(DATE_LOCALE"], ["export function CertificatePdf(", "let DATE_LOCALE = 'en-GB'\nexport function CertificatePdf("], [HOOK, HOOK + "\n  DATE_LOCALE = PL.dateLocale || 'en-GB'"]]],
  ['src/lib/personal/reportPdf.tsx', [["const when = (v: unknown): string => (v ? new Date(String(v)).toLocaleString('en-NG') : '')", "let DATE_LOCALE = 'en-NG'\nconst when = (v: unknown): string => (v ? new Date(String(v)).toLocaleString(DATE_LOCALE) : '')"], [HOOK, HOOK + "\n  DATE_LOCALE = PL.dateLocale || 'en-NG'"]]],
]
for (const [file, pairs] of edits) {
  let t = rd(file)
  if (t.includes('DATE_LOCALE') || (file.includes('officialTranscript') || file.includes('statementPdf')) && t.includes('PL.dateLocale')) { console.log('SKIP (done):', file); continue }
  for (const [a, b] of pairs) t = rep(t, a, b, file)
  wr(file, t)
  console.log('edited', file)
}