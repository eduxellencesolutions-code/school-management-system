const fs = require('fs')
const f = 'src/app/page.tsx'
let s = fs.readFileSync(f, 'utf8')
if (s.includes('generateMetadata')) { console.log('SKIP (done)'); process.exit(0) }
const NEW = {
  homeTitle: 'Eduxellence Results | Academic Operating System for Schools & Higher Institutions',
  homeDesc: 'A connected academic operating system for schools, universities, polytechnics and colleges \u2014 admissions, curriculum, course registration, attendance, results, approvals and institutional records in one platform.',
  homeOgTitle: 'Eduxellence Results | The Academic Operating System for Modern Education Institutions',
  homeOgDesc: 'From admission to academic record \u2014 one connected platform for schools, universities, polytechnics and colleges.',
  homeTwTitle: 'Eduxellence Results | Academic Operating System',
  homeTwDesc: 'One connected platform for schools and higher institutions \u2014 from admission to academic record.'
}
if (!/import \{[^}]*getTranslations[^}]*\} from 'next-intl\/server'/.test(s)) console.log('  WARNING: getTranslations import not found in page.tsx')
const lines = s.split('\n')
const i = lines.findIndex((l) => l.startsWith('export const metadata'))
if (i < 0) { console.log('  metadata export not found'); process.exit(1) }
let j = i + 1
while (j < lines.length && lines[j].replace(/\r$/, '') !== '}') j++
lines[i] = "export async function generateMetadata(): Promise<Metadata> {\n  const tx = await getTranslations('auto.seo')\n  return {"
lines[j] = '  }\n}'
s = lines.join('\n')
for (const [k, v] of Object.entries(NEW)) {
  const src = "'" + v.replace(/\u2014/g, '\\u2014') + "'"
  if (!s.includes(src)) { console.log('  NOT FOUND:', k); continue }
  s = s.split(src).join("tx('" + k + "')")
}
fs.writeFileSync(f, s, 'utf8')
const mp = 'messages/en.json'
const m = JSON.parse(fs.readFileSync(mp, 'utf8').replace(/^\uFEFF/, ''))
m.auto = m.auto || {}
m.auto.seo = { ...(m.auto.seo || {}), ...NEW }
fs.writeFileSync(mp, JSON.stringify(m, null, 2) + '\n', 'utf8')
console.log('edited', f)