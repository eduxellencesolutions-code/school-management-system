const fs = require('fs'), path = require('path'), ts = require('typescript')
const args = process.argv.slice(2)
const apply = args.includes('--apply')
const targets = args.filter(a => !a.startsWith('--')).map(a => a.replace(/\\/g, '/'))
if (!targets.length) { console.log('Usage: node scripts/i18n-convert.js [--apply] <folder-or-file> ...'); process.exit(1) }

const SKIP = /super-admin|platform-staff|\/api\/|\/lib\/|Pdf\.tsx$|\.d\.ts$/
const ATTRS = new Set(['placeholder', 'title', 'alt', 'aria-label', 'label'])
const walk = p => fs.statSync(p).isDirectory()
  ? fs.readdirSync(p).flatMap(n => /node_modules|\.next|\.git/.test(n) ? [] : walk(path.join(p, n)))
  : [p]
const files = [...new Set(targets.flatMap(walk).map(f => f.replace(/\\/g, '/')))]
  .filter(f => f.endsWith('.tsx') && !SKIP.test('/' + f))

const enPath = 'messages/en.json'
const en = JSON.parse(fs.readFileSync(enPath, 'utf8').replace(/^\uFEFF/, ''))
en.auto = en.auto || {}

const nsName = f => f.replace(/^src\//, '').replace(/^app\//, '').replace(/\.tsx$/, '')
  .split('/').map(s => s.replace(/[()\[\]]/g, '')).join('-').split(/[^A-Za-z0-9]+/).filter(Boolean)
  .map((w, i) => i ? w[0].toUpperCase() + w.slice(1) : w[0].toLowerCase() + w.slice(1)).join('')

const keyFor = (text, bucket) => {
  const words = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 5)
  let k = words.length ? words.map((w, i) => i ? w[0].toUpperCase() + w.slice(1) : w).join('') : 'text'
  if (/^\d/.test(k)) k = 't' + k
  let c = k, n = 2
  while (bucket[c] !== undefined && bucket[c] !== text) c = k + n++
  return c
}

const topFn = node => {
  let cur = node.parent, found = null
  while (cur && cur.kind !== ts.SyntaxKind.SourceFile) {
    if (ts.isFunctionDeclaration(cur) || ts.isArrowFunction(cur) || ts.isFunctionExpression(cur)) found = cur
    cur = cur.parent
  }
  return found
}
const compName = fn => {
  let name = fn.name && fn.name.text
  if (!name) {
    let p = fn.parent
    if (p && ts.isCallExpression(p)) p = p.parent
    if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) name = p.name.text
    else if ((fn.modifiers || []).some(m => m.kind === ts.SyntaxKind.DefaultKeyword) || (fn.parent && ts.isExportAssignment(fn.parent))) name = 'Default'
  }
  return name
}

const ENT = { middot: '\u00b7', amp: '&', nbsp: '\u00a0', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', ndash: '\u2013', mdash: '\u2014', times: '\u00d7', hellip: '\u2026', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = s => s.replace(/&(#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCharCode(+e.slice(1)) : (ENT[e] !== undefined ? ENT[e] : m))

const CALLEE = /^(toast(\.(success|error|info|warning|message))?|alert|set(Error|Message|Msg|Notice|Success|Feedback|FormError)\w*)$/
const collectLits = e => {
  if (!e) return []
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return [e]
  if (ts.isParenthesizedExpression(e)) return collectLits(e.expression)
  if (ts.isConditionalExpression(e)) return [...collectLits(e.whenTrue), ...collectLits(e.whenFalse)]
  if (ts.isBinaryExpression(e) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(e.operatorToken.kind)) return collectLits(e.right)
  return []
}

function processFile(file) {
  const src = fs.readFileSync(file, 'utf8')
  const nl = src.includes('\r\n') ? '\r\n' : '\n'
  if (/\btx\b/.test(src) && !/useTx\('auto\.|getTx\('auto\./.test(src)) return { converted: 0, manual: [{ line: 0, why: 'file already has its own tx', text: file }] }
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const line = pos => sf.getLineAndCharacterOfPosition(pos).line + 1
  const hits = [], manual = []
  const addLit = lit => {
    const text = lit.text.replace(/\s+/g, ' ').trim()
    if (/^[A-Z][A-Za-z]/.test(text) && /[A-Za-z]{3,}/.test(text) && !(/^[A-Z0-9 .,:\/\-]+$/.test(text) && text.length <= 6)) hits.push({ node: lit, pos: lit.getStart(), end: lit.getEnd(), text, kind: 'expr' })
  }
  const visit = n => {
    if (ts.isJsxText(n)) {
      const raw = src.slice(n.pos, n.end)
      const text = raw.replace(/\s+/g, ' ').trim()
      const plain = text.replace(/&[#A-Za-z0-9]+;/g, " ").trim()
      if (plain && /[A-Za-z]{2,}/.test(plain) && !(/^[A-Z0-9 .,:\/\-]+$/.test(plain) && plain.length <= 6)) {
        const sibs = n.parent.children || []
        const mixed = !/:$/.test(text) && sibs.some(s => ts.isJsxExpression(s) || ts.isJsxElement(s) || ts.isJsxFragment(s))
        if (mixed && !args.includes('--mixed')) manual.push({ line: line(n.pos), why: 'mixed content', text })
        else hits.push({ node: n, pos: n.pos, end: n.end, raw, text: decode(text), kind: 'text' })
      }
    } else if (ts.isJsxAttribute(n) && n.initializer && ts.isStringLiteral(n.initializer) && ATTRS.has(n.name.getText())) {
      const text = n.initializer.text.replace(/\s+/g, ' ').trim()
      if (/^[A-Z][A-Za-z]+/.test(text) && text.length > 2) hits.push({ node: n, pos: n.initializer.getStart(), end: n.initializer.getEnd(), text, kind: 'attr' })
    }
    if (ts.isJsxExpression(n) && n.expression && n.parent && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) collectLits(n.expression).forEach(addLit)
    if (ts.isCallExpression(n) && n.arguments.length && CALLEE.test(n.expression.getText())) collectLits(n.arguments[0]).forEach(addLit)
    if (ts.isPropertyAssignment(n) && /^(label|title|description|placeholder|heading|text|subtitle|hint|tooltip|helpText|emptyMessage|header)$/.test(n.name.getText()) && ts.isObjectLiteralExpression(n.parent) && n.parent.parent && (ts.isArrayLiteralExpression(n.parent.parent) || ts.isVariableDeclaration(n.parent.parent)) && (ts.isStringLiteral(n.initializer) || ts.isNoSubstitutionTemplateLiteral(n.initializer))) addLit(n.initializer)
    ts.forEachChild(n, visit)
  }
  visit(sf)
  if (!hits.length) return { converted: 0, manual }

  const groups = new Map()
  for (const h of hits) {
    const fn = topFn(h.node)
    const name = fn && compName(fn)
    if (!fn || !/^[A-Z]/.test(name || '') || !ts.isBlock(fn.body)) { manual.push({ line: line(h.pos), why: 'not in a component body', text: h.text }); continue }
    if (!groups.has(fn)) groups.set(fn, [])
    groups.get(fn).push(h)
  }
  if (!groups.size) return { converted: 0, manual }
  const imports = sf.statements.filter(ts.isImportDeclaration)
  

  const ns = nsName(file)
  const bucket = (en.auto[ns] = en.auto[ns] || {})
  const edits = []
  let needClient = false, needServer = false, converted = 0
  for (const [fn, hs] of groups) {
    const isAsync = (fn.modifiers || []).some(m => m.kind === ts.SyntaxKind.AsyncKeyword)
    if (isAsync) needServer = true; else needClient = true
    if (!/\bconst tx\b/.test(fn.body.getText())) {
      const at = fn.body.getStart() + 1
      edits.push({ pos: at, end: at, text: isAsync ? `${nl}  const tx = await getTx('auto.${ns}')` : `${nl}  const tx = useTx('auto.${ns}')` })
    }
    for (const h of hs) {
      const key = keyFor(h.text, bucket)
      bucket[key] = h.text
      if (h.kind === 'text') {
        const lead = h.raw.match(/^\s*/)[0], trail = h.raw.match(/\s*$/)[0]
        edits.push({ pos: h.pos, end: h.end, text: `${lead}{tx('${key}')}${trail}` })
      } else edits.push({ pos: h.pos, end: h.end, text: h.kind === 'expr' ? `tx('${key}')` : `{tx('${key}')}` })
      converted++
    }
  }
  const first0 = sf.statements[0]
  const last = imports.length ? imports[imports.length - 1] : (first0 && ts.isExpressionStatement(first0) && ts.isStringLiteral(first0.expression) ? first0 : null)
  let add = ''
  if (needClient && !src.includes('useTranslations as useTx')) add += `${nl}import { useTranslations as useTx } from 'next-intl'`
  if (needServer && !src.includes('getTranslations as getTx')) add += `${nl}import { getTranslations as getTx } from 'next-intl/server'`
  if (add) edits.push({ pos: last ? last.end : 0, end: last ? last.end : 0, text: add })

  edits.sort((a, b) => b.pos - a.pos || b.end - a.end)
  let out = src
  for (const e of edits) out = out.slice(0, e.pos) + e.text + out.slice(e.end)
  if (apply) fs.writeFileSync(file, out, 'utf8')
  return { converted, manual }
}

let total = 0, changed = 0
const report = []
for (const f of files) {
  const r = processFile(f)
  if (r.converted) { changed++; total += r.converted; console.log(String(r.converted).padStart(4), f) }
  r.manual.forEach(m => report.push(`${f}:${m.line}  [${m.why}]  ${m.text}`))
}
if (apply && total) fs.writeFileSync(enPath, JSON.stringify(en, null, 2) + '\n', 'utf8')
fs.writeFileSync('scripts/i18n-manual.txt', report.join('\n'), 'utf8')
console.log(`\n${apply ? 'APPLIED' : 'DRY RUN'}: ${total} strings in ${changed} files. Left for manual work: ${report.length} (see scripts/i18n-manual.txt)`)