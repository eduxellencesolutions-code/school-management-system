const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')
const FILES = ['src/app/founding-500/page.tsx', 'src/app/page.tsx', 'src/app/pricing/higher-institutions/page.tsx', 'src/app/products/postgraduate-tracker/page.tsx', 'src/app/products/solo-lecturer/page.tsx', 'src/app/products/student-companion/page.tsx', 'src/app/school-team/page.tsx', 'src/app/school-team/[id]/page.tsx', 'src/app/site/preview/page.tsx']
const field = (body, name) => {
  const m1 = body.match(new RegExp('\\b' + name + "\\s*:\\s*'((?:[^'\\\\]|\\\\.)*)'\\s*,?"))
  if (m1) return { raw: m1[0], val: m1[1].replace(/\\'/g, "'") }
  const m2 = body.match(new RegExp('\\b' + name + '\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"\\s*,?'))
  if (m2) return { raw: m2[0], val: m2[1].replace(/\\"/g, '"') }
  return null
}
const base = (f) => {
  const p = f.replace(/^src\/app\//, '').replace(/\/?page\.tsx$/, '')
  if (!p || p === 'page.tsx') return 'home'
  return p.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join('')
}
const mp = 'messages/en.json'
const msg = JSON.parse(rd(mp).replace(/^\uFEFF/, ''))
msg.auto = msg.auto || {}
msg.auto.seo = msg.auto.seo || {}
for (const f of FILES) {
  if (!fs.existsSync(f)) { console.log('  missing file:', f); continue }
  let s = rd(f)
  if (s.includes('generateMetadata')) { console.log('SKIP (done):', f); continue }
  const mm = s.match(/export const metadata(\s*:\s*Metadata)?\s*=\s*\{([^{}]*)\}/)
  if (!mm) { console.log('  MANUAL (no simple metadata):', f); continue }
  const body = mm[2]
  const t = field(body, 'title')
  const d = field(body, 'description')
  if (!t) { console.log('  MANUAL (no plain title):', f); continue }
  let rest = body
  for (const x of [t, d]) if (x) rest = rest.replace(x.raw, '')
  if (rest.replace(/[\s,]/g, '')) { console.log('  MANUAL (has other fields):', f); continue }
  const b = base(f)
  msg.auto.seo[b + 'Title'] = t.val
  if (d) msg.auto.seo[b + 'Desc'] = d.val
  const ret = d ? `{ title: tx('${b}Title'), description: tx('${b}Desc') }` : `{ title: tx('${b}Title') }`
  const fn = `export async function generateMetadata()${mm[1] ? ': Promise<Metadata>' : ''} {\n  const tx = await getSeoTx('auto.seo')\n  return ${ret}\n}`
  s = s.replace(mm[0], () => fn)
  s = s.replace(/^import /m, () => "import { getTranslations as getSeoTx } from 'next-intl/server'\nimport ")
  wr(f, s)
  console.log('edited', f)
}
wr(mp, JSON.stringify(msg, null, 2) + '\n')