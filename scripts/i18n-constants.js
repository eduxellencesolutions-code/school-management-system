const fs = require('fs'), path = require('path'), ts = require('typescript')
const args = process.argv.slice(2)
const apply = args.includes('--apply')
const targets = args.filter(a => !a.startsWith('--')).map(a => a.replace(/\\/g, '/'))
if (!targets.length) { console.log('Usage: node scripts/i18n-constants.js [--apply] <folder-or-file> ...'); process.exit(1) }
const SKIP = /super-admin|platform-staff|\/api\/|\/lib\/|Pdf\.tsx$|\.d\.ts$/
const TEXTPROPS = /^(label|title|description|placeholder|heading|text|subtitle|hint|tooltip|helpText|emptyMessage|header|why|how|desc|summary|caption|note|help|body|blurb|tagline|question|answer|cta)$/
const walk = p => fs.statSync(p).isDirectory() ? fs.readdirSync(p).flatMap(n => /node_modules|\.next|\.git/.test(n) ? [] : walk(path.join(p, n))) : [p]
const files = [...new Set(targets.flatMap(walk).map(f => f.replace(/\\/g, '/')))].filter(f => f.endsWith('.tsx') && !SKIP.test('/' + f))
const enPath = 'messages/en.json'
const en = JSON.parse(fs.readFileSync(enPath, 'utf8').replace(/^\uFEFF/, ''))
en.auto = en.auto || {}
const nsName = f => f.replace(/^src\//, '').replace(/^app\//, '').replace(/\.tsx$/, '').split('/').map(s => s.replace(/[()\[\]]/g, '')).join('-').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w, i) => i ? w[0].toUpperCase() + w.slice(1) : w[0].toLowerCase() + w.slice(1)).join('')
const keyFor = (text, bucket) => {
  const words = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 5)
  let k = words.length ? words.map((w, i) => i ? w[0].toUpperCase() + w.slice(1) : w).join('') : 'text'
  if (/^\d/.test(k)) k = 't' + k
  let c = k, n = 2
  while (bucket[c] !== undefined && bucket[c] !== text) c = k + n++
  return c
}
const topFn = node => { let cur = node.parent, found = null; while (cur && cur.kind !== ts.SyntaxKind.SourceFile) { if (ts.isFunctionDeclaration(cur) || ts.isArrowFunction(cur) || ts.isFunctionExpression(cur)) found = cur; cur = cur.parent } return found }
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
const okText = t => /^[A-Z][A-Za-z]/.test(t) && /[A-Za-z]{3,}/.test(t) && !(/^[A-Z0-9 .,:\/\-]+$/.test(t) && t.length <= 6)
const isStr = n => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)

function processFile(file) {
  const src = fs.readFileSync(file, 'utf8')
  const nl = src.includes('\r\n') ? '\r\n' : '\n'
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const ns = nsName(file)
  const bucket = (en.auto[ns] = en.auto[ns] || {})
  const edits = [], report = [], fnLines = new Map()
  let converted = 0, needClient = false, needServer = false
  const asyncOf = fn => (fn.modifiers || []).some(m => m.kind === ts.SyntaxKind.AsyncKeyword)
  const txStmt = fn => fn.body.statements.find(s => ts.isVariableStatement(s) && s.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === 'tx'))

  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st) || st.declarationList.declarations.length !== 1) continue
    if (!(st.declarationList.flags & ts.NodeFlags.Const)) continue
    const d = st.declarationList.declarations[0]
    if (!ts.isIdentifier(d.name) || !d.initializer) continue
    const init = d.initializer
    let core = init
    while (ts.isAsExpression(core) || ts.isParenthesizedExpression(core) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(core))) core = core.expression
    if (!ts.isArrayLiteralExpression(core) && !ts.isObjectLiteralExpression(core)) continue
    const recordAll = d.type && /^Record<\s*string\s*,\s*string\s*>$/.test(d.type.getText().replace(/\s+/g, ' '))
    const lits = []
    const collect = n => {
      if (ts.isPropertyAssignment(n) && isStr(n.initializer)) {
        const pn = n.name.getText()
        if (TEXTPROPS.test(pn) || (recordAll && n.parent === core)) lits.push(n.initializer)
      }
      ts.forEachChild(n, collect)
    }
    collect(init)
    const good = lits.filter(l => okText(l.text.replace(/\s+/g, ' ').trim()))
    if (!good.length) continue
    const name = d.name.text
    if ((st.modifiers || []).some(m => m.kind === ts.SyntaxKind.ExportKeyword)) { report.push(`${file}: ${name} - exported, skipped`); continue }
    let bad = ''
    const refFns = new Set()
    const findRefs = n => {
      if (ts.isIdentifier(n) && n.text === name && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n)) {
        const fn = topFn(n)
        if (fn && /^[A-Z]/.test(compName(fn) || '') && ts.isBlock(fn.body)) refFns.add(fn)
        else bad = 'used outside a component'
      }
      ts.forEachChild(n, findRefs)
    }
    sf.statements.forEach(s => { if (s !== st) findRefs(s) })
    for (const fn of refFns) {
      const t = txStmt(fn)
      if (t && !/useTx\(|getTx\(/.test(t.getText())) bad = 'component has its own tx'
    }
    if (bad || !refFns.size) { report.push(`${file}: ${name} - ${bad || 'not used by any component'}, skipped`); continue }

    const keyed = good.map(l => { const text = l.text.replace(/\s+/g, ' ').trim(); const key = keyFor(text, bucket); bucket[key] = text; return { l, key } })
    const base = init.getStart()
    let initText = src.slice(base, init.getEnd())
    for (const k of [...keyed].sort((a, b) => b.l.getStart() - a.l.getStart())) {
      const s = k.l.getStart() - base, e = k.l.getEnd() - base
      initText = initText.slice(0, s) + `tx('${k.key}')` + initText.slice(e)
    }
    const semi = src[st.end - 1] === ';' ? ';' : ''
    const typeText = d.type ? ': ' + d.type.getText() : ''
    edits.push({ pos: st.getStart(), end: st.end, text: `const build${name} = (tx: (key: any) => string)${typeText} => (${initText})${semi}` })
    converted += keyed.length
    for (const fn of refFns) { if (!fnLines.has(fn)) fnLines.set(fn, []); fnLines.get(fn).push(`const ${name} = build${name}(tx)`) }
  }
  if (!edits.length) return { converted: 0, report }

  for (const [fn, lines] of fnLines) {
    const isAsync = asyncOf(fn)
    if (isAsync) needServer = true; else needClient = true
    const existing = txStmt(fn)
    const body = lines.map(l => `${nl}  ${l}`).join('')
    if (existing) edits.push({ pos: existing.end, end: existing.end, text: body })
    else {
      const at = fn.body.getStart() + 1
      const hook = isAsync ? `const tx = await getTx('auto.${ns}')` : `const tx = useTx('auto.${ns}')`
      edits.push({ pos: at, end: at, text: `${nl}  ${hook}${body}` })
    }
  }
  const imports = sf.statements.filter(ts.isImportDeclaration)
  const first = sf.statements[0]
  const anchor = imports.length ? imports[imports.length - 1] : (first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) ? first : null)
  let add = ''
  if (needClient && !src.includes('useTranslations as useTx')) add += `${nl}import { useTranslations as useTx } from 'next-intl'`
  if (needServer && !src.includes('getTranslations as getTx')) add += `${nl}import { getTranslations as getTx } from 'next-intl/server'`
  if (add) edits.push({ pos: anchor ? anchor.end : 0, end: anchor ? anchor.end : 0, text: add })
  edits.sort((a, b) => b.pos - a.pos || b.end - a.end)
  let out = src
  for (const e of edits) out = out.slice(0, e.pos) + e.text + out.slice(e.end)
  if (apply) fs.writeFileSync(file, out, 'utf8')
  return { converted, report }
}

let total = 0, changed = 0
const lines = []
for (const f of files) {
  const r = processFile(f)
  if (r.converted) { changed++; total += r.converted; console.log(String(r.converted).padStart(4), f) }
  lines.push(...r.report)
}
if (apply && total) fs.writeFileSync(enPath, JSON.stringify(en, null, 2) + '\n', 'utf8')
fs.writeFileSync('scripts/i18n-constants-report.txt', lines.join('\n'), 'utf8')
console.log(`\n${apply ? 'APPLIED' : 'DRY RUN'}: ${total} strings in ${changed} files. Skipped constants: ${lines.length} (see scripts/i18n-constants-report.txt)`)