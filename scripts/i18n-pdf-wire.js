const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')

for (const l of ['fr', 'es']) {
  const m = JSON.parse(rd(`messages/${l}.json`).replace(/^\uFEFF/, ''))
  const out = (m.auto && m.auto.pdf) ? m.auto.pdf : {}
  wr(`src/lib/pdf/pdfLabels.${l}.json`, JSON.stringify(out, null, 2) + '\n')
  console.log(l, Object.keys(out).length, 'labels synced')
}

const lp = 'src/lib/pdf/pdfLabels.ts'
let ts = rd(lp)
if (!ts.includes('loadPdfLabels')) {
  ts += [
    "",
    "export async function loadPdfLabels(locale?: string | null): Promise<PdfLabels> {",
    "  const raw = locale ?? (typeof document !== 'undefined' ? document.documentElement.lang : '')",
    "  const l = String(raw || '').slice(0, 2).toLowerCase()",
    "  try {",
    "    if (l === 'fr') return { ...PDF_EN, ...(await import('./pdfLabels.fr.json')).default }",
    "    if (l === 'es') return { ...PDF_EN, ...(await import('./pdfLabels.es.json')).default }",
    "  } catch { /* fall back to English */ }",
    "  return PDF_EN",
    "}",
    ""
  ].join('\n')
  wr(lp, ts)
}

const IMP = "import { loadPdfLabels } from '@/lib/pdf/pdfLabels'\n"
const IMP_ROUTE = IMP + "import { getLocale } from 'next-intl/server'\n"
const LOC = "labels: await loadPdfLabels(await getLocale().catch(() => 'en'))"
const EDITS = [
  ['src/lib/results/transcriptFiles.tsx', IMP, [['codeIncluded={Boolean(code)} />', 'codeIncluded={Boolean(code)} labels={await loadPdfLabels()} />']]],
  ['src/lib/results/statementExports.tsx', IMP, [['generatedAt={new Date().toISOString()} />,', 'generatedAt={new Date().toISOString()} labels={await loadPdfLabels()} />,']]],
  ['src/lib/documents/certificateFiles.tsx', IMP, [['verifyHost={origin} />).toBlob()\n  }\n  const { CertificatePdf }', 'verifyHost={origin} labels={await loadPdfLabels()} />).toBlob()\n  }\n  const { CertificatePdf }']]],
  ['src/lib/documents/transcriptTemplateRender.tsx', IMP, [['verifyHost={a.verifyHost} />).toBlob()', 'verifyHost={a.verifyHost} labels={await loadPdfLabels()} />).toBlob()']]],
  ['src/app/api/my-academics/reports/[id]/pdf/route.ts', IMP_ROUTE, [['StudentReportDocument({ report })', `StudentReportDocument({ report, ${LOC} })`]]],
  ['src/app/api/personal/reports/[id]/pdf/route.ts', IMP_ROUTE, [['LecturerReportDocument({ report })', `LecturerReportDocument({ report, ${LOC} })`]]],
]
for (const [f, imp, pairs] of EDITS) {
  let s = rd(f)
  if (s.includes('PdfLabels')) { console.log('SKIP (done):', f); continue }
  let ok = 0
  for (const [a, b] of pairs) {
    let a2 = a, s2 = s
    if (!s.includes(a2)) a2 = a.replace(/\n/g, '\r\n')
    if (s.includes(a2)) { s = s.replace(a2, a === a2 ? b : b.replace(/\n/g, '\r\n')); ok++ } else console.log('  NOT FOUND in', f, ':', a.slice(0, 60))
  }
  if (ok) s = s.replace(/^import /m, imp + 'import ')
  wr(f, s)
  console.log(f, ok ? 'wired' : 'UNCHANGED')
}