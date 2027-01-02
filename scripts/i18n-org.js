const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')

let f = 'src/lib/pdf/pdfLabels.ts'
let s = rd(f)
if (!s.includes('loadOrgPdfLabels')) {
  s += [
    "",
    "export async function loadOrgPdfLabels(): Promise<PdfLabels> {",
    "  try {",
    "    const { createClient } = await import('@/lib/supabase/client')",
    "    const { data } = await (createClient() as any).rpc('my_report_language')",
    "    if (typeof data === 'string' && data) return loadPdfLabels(data)",
    "  } catch { /* use the viewer's language */ }",
    "  return loadPdfLabels()",
    "}",
    ""
  ].join('\n')
  wr(f, s)
  console.log('added loadOrgPdfLabels')
}

const callers = [
  'src/lib/results/transcriptFiles.tsx',
  'src/lib/documents/certificateFiles.tsx',
  'src/lib/documents/transcriptTemplateRender.tsx',
  'src/lib/level/levelSheetFiles.tsx',
]
for (const c of callers) {
  const t = rd(c)
  if (!t.includes('loadPdfLabels')) { console.log('SKIP (done or none):', c); continue }
  wr(c, t.split('loadPdfLabels').join('loadOrgPdfLabels'))
  console.log('switched', c)
}

const wp = 'scripts/i18n-pdf-wire.js'
let w = rd(wp)
const old = "if (s.includes('loadPdfLabels')) { console.log('SKIP (done):', f); continue }"
if (w.includes(old)) { wr(wp, w.split(old).join("if (s.includes('PdfLabels')) { console.log('SKIP (done):', f); continue }")); console.log('patched wire script') }