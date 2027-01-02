const fs = require('fs')
const path = require('path')
const ROOT = process.cwd()
const norm = (p) => p.split(path.sep).join('/')
const LOCALES = ['en', 'fr', 'es']

const EXCLUDE = [
  [/\/components\/super-admin\//, 'super-admin (internal staff)'],
  [/\/app\/\(super-admin\)\//, 'super-admin (internal staff)'],
  [/\/app\/api\/(webhooks|cron|platform-staff|admin|our-team)\//, 'internal APIs and staff emails'],
  [/\/lib\/staff\//, 'staff notifications'],
  [/\/lib\/billing\/notifyDispute/, 'internal billing alert'],
  [/\/i18n\//, 'i18n plumbing'],
  [/\.d\.ts$/, 'type files'], [/\/types\//, 'type files'],
  [/\.(test|spec)\./, 'tests'], [/\/__tests__\//, 'tests'],
]

const merge = (a, b) => {
  for (const k of Object.keys(b)) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) { a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}; merge(a[k], b[k]) } else a[k] = b[k]
  }
  return a
}
const has = (tree, p) => { let n = tree; for (const seg of p.split('.')) { if (n && typeof n === 'object' && seg in n) n = n[seg]; else return false } return true }

const trees = { en: {}, fr: {}, es: {} }
const loaded = { en: 0, fr: 0, es: 0 }
const walkMsg = (d) => {
  for (const f of fs.readdirSync(d)) {
    const q = path.join(d, f)
    if (fs.statSync(q).isDirectory()) { walkMsg(q); continue }
    if (!f.endsWith('.json')) continue
    const base = f.slice(0, -5)
    const loc = LOCALES.includes(base) ? base : LOCALES.find((l) => norm(q).split('/').includes(l))
    if (!loc) continue
    const obj = JSON.parse(fs.readFileSync(q, 'utf8').replace(/^\uFEFF/, ''))
    const seg = norm(q)
    if (seg.includes('/messages/personal/')) merge(trees[loc], { personal: obj })
    else if (seg.includes('/messages/setupFlow/')) merge(trees[loc], { setupFlow: obj })
    else merge(trees[loc], obj)
    loaded[loc]++
  }
}
walkMsg(path.join(ROOT, 'messages'))

const pdf = {}
for (const l of LOCALES) pdf[l] = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/lib/pdf/pdfLabels.' + (l === 'en' ? 'en' : l) + '.json'), 'utf8'))

const files = []
const walkSrc = (d) => {
  for (const f of fs.readdirSync(d)) {
    const q = path.join(d, f)
    if (fs.statSync(q).isDirectory()) { if (!/node_modules|\.next|\.git/.test(f)) walkSrc(q) } else if (/\.(ts|tsx)$/.test(f)) files.push(q)
  }
}
walkSrc(path.join(ROOT, 'src'))

const strip = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length))
  .replace(/^\s*import[^;\n]*\n/gm, (m) => ' '.repeat(m.length - 1) + '\n')
const lineOf = (s, i) => s.slice(0, i).split('\n').length
const okText = (t) => {
  t = t.trim()
  return t.length >= 3 && /^[A-Z]/.test(t) && /[a-z]/.test(t) && !/^(https?:|www\.)/.test(t) && !/[=;(){}]/.test(t) && !/\s\|\s/.test(t) && !/\d{4}\/\d/.test(t) && !/^(React|Next|Fragment|Suspense|Link|Image)\b/.test(t) && !/^[A-Z][a-z]+[A-Z]\w*$/.test(t)
}
const area = (rel) => (/\/api\//.test('/' + rel) || /actions\.ts$/.test(rel) || /\/lib\/email\//.test('/' + rel)) ? 'server' : (/^src\/(app|components|features)\//.test(rel) ? 'screen' : 'lib')

const excluded = {}
const missingKeys = { en: [], fr: [], es: [] }
const missingPdf = { en: [], fr: [], es: [] }
const hard = []
let scanned = 0, withHook = 0, keyCalls = 0, dynCalls = 0, pdfRefs = 0

for (const file of files) {
  const rel = norm(path.relative(ROOT, file))
  const ex = EXCLUDE.find(([re]) => re.test('/' + rel))
  if (ex) { excluded[ex[1]] = (excluded[ex[1]] || 0) + 1; continue }
  scanned++
  const raw = fs.readFileSync(file, 'utf8')
  const code = strip(raw)

  const fnNames = new Set(['useTranslations', 'getTranslations'])
  for (const m of raw.matchAll(/\b(?:useTranslations|getTranslations)\s+as\s+(\w+)/g)) fnNames.add(m[1])
  const declRe = new RegExp('const\\s+(\\w+)\\s*=\\s*(?:await\\s+)?(?:' + [...fnNames].join('|') + ')\\(\\s*(?:\\{[^}]*?namespace:\\s*)?[\'"]([^\'"]+)[\'"]', 'g')
  const vars = new Map()
  for (const m of code.matchAll(declRe)) { if (!vars.has(m[1])) vars.set(m[1], new Set()); vars.get(m[1]).add(m[2]) }
  if (vars.size) withHook++
  for (const [name, nss] of vars) {
    const callRe = new RegExp('\\b' + name + '\\(\\s*([\'"])([A-Za-z0-9_.\\-]*[A-Za-z0-9])\\1', 'g')
    for (const m of code.matchAll(callRe)) {
      keyCalls++
      for (const loc of LOCALES) {
        if (![...nss].some((ns) => has(trees[loc], ns + '.' + m[2]))) missingKeys[loc].push(rel + ':' + lineOf(code, m.index) + '  ' + name + "('" + m[2] + "')  [" + [...nss].join(' | ') + ']')
      }
    }
    dynCalls += (code.match(new RegExp('\\b' + name + '\\(\\s*\\x60', 'g')) || []).length
  }

  if (raw.includes('@/lib/pdf/pdfLabels')) {
    for (const m of code.matchAll(/\b(?:PL|L)\.([A-Za-z_][A-Za-z0-9_]*)/g)) {
      pdfRefs++
      for (const loc of LOCALES) if (m[1] !== 'dateLocale' && !(m[1] in pdf[loc])) missingPdf[loc].push(rel + ':' + lineOf(code, m.index) + '  ' + m[1])
    }
  }

  if (/\/lib\/pdf\//.test('/' + rel)) continue
  const hits = []
  for (const m of code.matchAll(/>\s*([A-Z][^<>{}=;\n]{2,}?)\s*</g)) {
    const before = code.slice(Math.max(0, m.index - 60), m.index)
    if (/=\s*$/.test(before) || /\b[A-Z]\w*<[^<>]*$/.test(before) || /\b[a-z]\w*<[^<>]*$/.test(before)) continue
    if (okText(m[1])) hits.push([lineOf(code, m.index), 'text', m[1].trim()])
  }
  for (const m of code.matchAll(/\b(?:placeholder|title|aria-label|alt|label|helperText|description|emptyText|tooltip|heading|subtitle)\s*=\s*(?:"([^"]+)"|\{\s*'([^']+)'\s*\}|\{\s*"([^"]+)"\s*\})/g)) {
    const t = m[1] || m[2] || m[3]
    if (okText(t)) hits.push([lineOf(code, m.index), 'attr', t])
  }
  for (const m of code.matchAll(/\b(?:toast(?:\.(?:error|success|loading))?|alert|confirm|setError|setMessage|setMsg)\(\s*(?:'([^']+)'|"([^"]+)")/g)) {
    const t = m[1] || m[2]
    if (okText(t)) hits.push([lineOf(code, m.index), 'message', t])
  }
  if (hits.length) hard.push({ rel, area: area(rel), hits })
}

const out = []
const log = (s = '') => { out.push(s); console.log(s) }
log('=== MESSAGE FILES LOADED  en: ' + loaded.en + '  fr: ' + loaded.fr + '  es: ' + loaded.es)
log('=== SCANNED ' + scanned + ' files; ' + withHook + ' use translations; excluded by policy: ' + (Object.entries(excluded).map(([k, v]) => v + ' ' + k).join(', ') || 'none'))
log()
log('=== 1. KEYS USED IN CODE (' + keyCalls + ' literal calls checked, ' + dynCalls + ' dynamic skipped)')
for (const loc of LOCALES) log('  missing in ' + loc + ': ' + missingKeys[loc].length)
log('=== 2. PDF LABEL KEYS (' + pdfRefs + ' references checked)')
for (const loc of LOCALES) log('  missing in ' + loc + ': ' + missingPdf[loc].length)
log()
const byArea = { screen: [], server: [], lib: [] }
for (const h of hard) byArea[h.area].push(h)
log('=== 3. HARD-CODED TEXT STILL IN CODE')
for (const a of ['screen', 'server', 'lib']) log('  ' + a + ': ' + byArea[a].reduce((n, h) => n + h.hits.length, 0) + ' strings in ' + byArea[a].length + ' files')
log()
for (const a of ['screen', 'server', 'lib']) {
  log('--- ' + a.toUpperCase() + ' files, most strings first')
  byArea[a].sort((x, y) => y.hits.length - x.hits.length).slice(0, 25).forEach((h) => log(String(h.hits.length).padStart(4) + '  ' + h.rel + '   e.g. line ' + h.hits[0][0] + ': ' + h.hits[0][2].slice(0, 60)))
  log()
}
for (const loc of LOCALES) if (missingKeys[loc].length) { log('--- KEYS MISSING IN ' + loc); [...new Set(missingKeys[loc])].slice(0, 60).forEach((x) => log('  ' + x)); log() }
for (const loc of LOCALES) if (missingPdf[loc].length) { log('--- PDF LABELS MISSING IN ' + loc); [...new Set(missingPdf[loc])].slice(0, 60).forEach((x) => log('  ' + x)); log() }

const detail = ['FULL LIST OF HARD-CODED STRINGS', ''].concat(...hard.map((h) => ['[' + h.area + '] ' + h.rel].concat(h.hits.map((x) => '   ' + x[0] + ' (' + x[1] + ') ' + x[2]))))
fs.writeFileSync('scripts/i18n-audit-report.txt', out.concat(['', '', ...detail]).join('\n'), 'utf8')
console.log('Full report: scripts/i18n-audit-report.txt')
process.exit(missingKeys.en.length + missingKeys.fr.length + missingKeys.es.length + missingPdf.en.length + missingPdf.fr.length + missingPdf.es.length ? 1 : 0)