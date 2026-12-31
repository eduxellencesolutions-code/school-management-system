/**
 * scripts/codemod-i18n.js — v2.1
 */

const fs = require('fs')
const path = require('path')
const ts = require('typescript')

const EN_PATH = 'messages/en.json'
const OUT_DIR = 'codemod-output'

const TRANSLATABLE_ATTRS = new Set([
  'placeholder', 'title', 'aria-label', 'alt', 'label', 'hint',
])

const TRANSLATABLE_CALLS = new Set([
  'toast.error', 'toast.success', 'toast.loading',
  'window.confirm', 'window.prompt', 'window.alert',
  'confirm', 'alert', 'prompt',
])

const SKIP_GLOBS = [
  '(super-admin)',
  'components/super-admin',
  'lib/email/addonReminder.ts',
  'lib/staff/notify.ts',
  'lib/documents/CertificatePdf.tsx',
  'lib/documents/certificateFiles.tsx',
  'lib/level/levelSheetFiles.tsx',
  'lib/leaderboard/recognitionLabels.ts',
  'api/cron',
  'components/personal/ProductPage.tsx',
]

function shouldSkip(file) {
  const norm = file.replace(/\\/g, '/')
  return SKIP_GLOBS.some((g) => norm.includes(g))
}

function unescapeEntities(s) {
  return s
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
}

function looksLikeUiText(s) {
  if (!s) return false
  const trimmed = s.trim()
  if (trimmed.length < 2) return false
  if (!/[a-zA-Z]/.test(trimmed)) return false
  if (/^https?:\/\//.test(trimmed)) return false
  if (/^\/[a-zA-Z0-9/_-]+$/.test(trimmed)) return false
  if (!/\s/.test(trimmed) && (trimmed.includes('-') || trimmed.includes(':'))) return false
  return true
}

function isFragmentText(s) {
  const trimmed = s.trim()
  if (!trimmed) return true
  if (trimmed.length <= 2) return true
  if (/^[-|,;:·]/.test(trimmed)) return true
  if (/[|,;·]$/.test(trimmed)) return true
  if (/^['"]/.test(trimmed) || /['"]$/.test(trimmed)) return true
  if (!/[a-zA-Z]/.test(trimmed)) return true
  return false
}

/**
 * Does this JsxText node have a sibling JsxExpression in the same JSX element?
 * The text node's parent is the JsxElement's children array — check the
 * previous and next siblings.
 */
function hasSiblingExpression(jsxTextNode) {
  const parent = jsxTextNode.parent
  if (!parent || !parent.children) return false
  const idx = parent.children.indexOf(jsxTextNode)
  if (idx < 0) return false
  const prev = parent.children[idx - 1]
  const next = parent.children[idx + 1]
  if (prev && ts.isJsxExpression(prev)) return true
  if (next && ts.isJsxExpression(next)) return true
  return false
}

function loadEn() {
  return JSON.parse(fs.readFileSync(EN_PATH, 'utf8'))
}

function flattenEn(en) {
  const out = new Map()
  const walk = (o, p = '') => {
    for (const k of Object.keys(o)) {
      const q = p ? p + '.' + k : k
      if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) walk(o[k], q)
      else out.set(q, o[k])
    }
  }
  walk(en)
  return out
}

function namespaceForFile(file, sourceFile) {
  let found = null
  const walk = (node) => {
    if (found) return
    if (ts.isCallExpression(node) && node.arguments.length > 0) {
      const calleeText = node.expression.getText(sourceFile)
      if (calleeText === 'useTranslations' || calleeText === 'getTranslations') {
        const arg = node.arguments[0]
        if (ts.isStringLiteral(arg)) { found = arg.text; return }
      }
    }
    ts.forEachChild(node, walk)
  }
  walk(sourceFile)
  if (found) return found

  // Derive namespace from path.
  // - If the file is named meaningfully (not page/index/route/layout): use filename
  // - Otherwise: skip dynamic segments [id], route groups (dashboard), src/app,
  //   and join the last two meaningful segments (e.g. 'ai-setup-review' → aiSetupReview)
  const parts = file.replace(/\\/g, '/').split('/')
  const base = parts[parts.length - 1].replace(/\.(tsx?|jsx?)$/, '')

  let candidate
  if (base !== 'page' && base !== 'index' && base !== 'route' && base !== 'layout') {
    candidate = base
  } else {
    const meaningful = parts
      .slice(0, -1)
      .filter(s => s && s !== 'src' && s !== 'app' && !/^\(.*\)$/.test(s) && !/^\[.*\]$/.test(s))
    candidate = meaningful.length >= 2
      ? meaningful[meaningful.length - 2] + '-' + meaningful[meaningful.length - 1]
      : (meaningful[meaningful.length - 1] || 'page')
  }
  const camel = candidate.replace(/[-_](.)/g, (_, c) => c.toUpperCase())
  const cleaned = camel.replace(/[^a-zA-Z0-9]/g, '') || 'page'
  return cleaned.charAt(0).toLowerCase() + cleaned.slice(1)
}

function isClientFile(sourceFile) {
  for (const stmt of sourceFile.statements) {
    if (ts.isExpressionStatement(stmt) && ts.isStringLiteral(stmt.expression)) {
      const text = stmt.expression.text
      if (text === 'use client') return true
      if (text === 'use server') return false
    } else { break }
  }
  return false
}

function collectEdits(sourceFile, file, en) {
  const edits = []
  const fragments = []
  const ns = namespaceForFile(file, sourceFile)
  let nextIdx = 1
  const nextPlaceholder = () => 'k' + (nextIdx++)

  function handleText(text, node, kind, isJsxText) {
    const start = node.getStart(sourceFile)
    const end = node.getEnd()
    const trimmed = text.trim()
    const clean = unescapeEntities(trimmed)

    if (!looksLikeUiText(clean)) return

    // Fragment by text pattern
    if (isFragmentText(trimmed)) {
      fragments.push({
        line: sourceFile.getLineAndCharacterOfPosition(start).line + 1,
        text: trimmed,
        hint: 'fragment — punctuation-bounded or short piece',
      })
      return
    }

    // Fragment by sibling expression (JSX text only)
    if (isJsxText && hasSiblingExpression(node)) {
      fragments.push({
        line: sourceFile.getLineAndCharacterOfPosition(start).line + 1,
        text: trimmed,
        hint: 'fragment — inline piece adjacent to a JSX expression',
      })
      return
    }

    const placeholder = nextPlaceholder()
    edits.push({ start, end, placeholder, originalText: clean, kind })
  }

  function visit(node) {
    if (ts.isJsxText(node)) {
      handleText(node.text, node, 'jsx-text', true)
    }
    if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
      const attrName = node.name.getText(sourceFile)
      if (TRANSLATABLE_ATTRS.has(attrName)) {
        handleText(node.initializer.text, node.initializer, 'jsx-attr:' + attrName, false)
      }
    }
    if (ts.isCallExpression(node) && node.arguments.length > 0) {
      const callee = node.expression.getText(sourceFile)
      if (TRANSLATABLE_CALLS.has(callee)) {
        const arg = node.arguments[0]
        if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
          handleText(arg.text, arg, 'call:' + callee, false)
        } else if (ts.isTemplateExpression(arg)) {
          fragments.push({
            line: sourceFile.getLineAndCharacterOfPosition(arg.getStart(sourceFile)).line + 1,
            text: arg.getText(sourceFile).slice(0, 100),
            hint: 'template literal with interpolation — needs manual key with placeholders',
          })
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return { ns, edits, fragments, isClient: isClientFile(sourceFile) }
}

function applyEdits(text, edits) {
  // Guard: reject overlapping edits — never silently corrupt the file
  const byStart = [...edits].sort((a, b) => a.start - b.start)
  for (let i = 1; i < byStart.length; i++) {
    if (byStart[i].start < byStart[i - 1].end) {
      const a = byStart[i - 1]
      const b = byStart[i]
      throw new Error(
        `Overlapping edits — aborting file write.\n` +
        `  edit A: [${a.start},${a.end}) ${JSON.stringify(a.replacement)}\n` +
        `  edit B: [${b.start},${b.end}) ${JSON.stringify(b.replacement)}\n` +
        `  Inspect the file manually around offset ${a.start}.`
      )
    }
  }
  const sorted = [...edits].sort((a, b) => b.start - a.start)
  let out = text
  for (const e of sorted) {
    out = out.slice(0, e.start) + e.replacement + out.slice(e.end)
  }
  return out
}

function addHook(text, file, ns, isClient) {
  const importLine = isClient
    ? `import { useTranslations } from 'next-intl'\n`
    : `import { getTranslations } from 'next-intl/server'\n`
  const hasImport = /\bfrom\s+['"]next-intl(\/server)?['"]/.test(text)
  const hookLine = isClient
    ? `  const t = useTranslations('${ns}')\n`
    : `  const t = await getTranslations('${ns}')\n`

  let out = text

  // 1. Insert import at top (after 'use client' if present)
  if (!hasImport) {
    const src = ts.createSourceFile(file, out, ts.ScriptTarget.Latest, true)
    let insertAt = 0
    for (const stmt of src.statements) {
      if (ts.isExpressionStatement(stmt) && ts.isStringLiteral(stmt.expression) && stmt.expression.text === 'use client') {
        insertAt = stmt.getEnd() + 1
        continue
      }
      break
    }
    out = out.slice(0, insertAt) + importLine + out.slice(insertAt)
  }

  // 2. Re-parse AFTER import insertion — node positions now match `out`
  const src2 = ts.createSourceFile(file, out, ts.ScriptTarget.Latest, true)
  let hookInsertPos = -1
  const findDefaultExport = (node) => {
    if (hookInsertPos >= 0) return
    if (ts.isFunctionDeclaration(node)
        && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)
        && node.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword)) {
      if (node.body) {
        hookInsertPos = node.body.getStart(src2) + 1
      }
    }
    ts.forEachChild(node, findDefaultExport)
  }
  findDefaultExport(src2)

  if (hookInsertPos >= 0) {
    out = out.slice(0, hookInsertPos) + '\n' + hookLine + out.slice(hookInsertPos)
  } else {
    console.warn(`⚠️  Could not auto-insert hook — insert manually: ${hookLine.trim()}`)
  }

  return out
}

function main() {
  const args = process.argv.slice(2)
  const mode = args.includes('--scan') ? 'scan' : args.includes('--apply') ? 'apply' : null
  const addHookFlag = args.includes('--add-hook')
  const keymapIdx = args.indexOf('--keymap')
  const keymapFile = keymapIdx >= 0 ? args[keymapIdx + 1] : null
  const files = args.filter((a, i) => !a.startsWith('--') && !(keymapIdx >= 0 && i === keymapIdx + 1))

  if (!mode || files.length === 0) {
    console.error('Usage:')
    console.error('  node scripts/codemod-i18n.js --scan  <file...>')
    console.error('  node scripts/codemod-i18n.js --apply <file...> --keymap <keymap.json> [--add-hook]')
    process.exit(1)
  }

  const en = flattenEn(loadEn())
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR)

  if (mode === 'scan') {
    for (const file of files) {
      if (!fs.existsSync(file)) { console.error(`SKIP (not found): ${file}`); continue }
      if (shouldSkip(file)) { console.log(`SKIP (deferred): ${file}`); continue }
      const text = fs.readFileSync(file, 'utf8')
      const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
      const { ns, edits, fragments, isClient } = collectEdits(sourceFile, file, en)

      console.log('\n══════════════════════════════════════════════════════════')
      console.log(`FILE: ${file}`)
      console.log(`NAMESPACE: ${ns}`)
      console.log(`CLIENT: ${isClient}`)
      console.log(`CANDIDATES: ${edits.length}`)
      console.log(`FRAGMENTS: ${fragments.length}`)
      console.log('── Standalone candidates (auto-keyed as k1, k2, ...):')
      for (const e of edits) console.log(`  ${e.placeholder} = ${JSON.stringify(e.originalText)}  [${e.kind}]`)
      if (fragments.length > 0) {
        console.log('── Fragments (NOT edited — manual review):')
        for (const f of fragments) console.log(`  L${f.line}: ${JSON.stringify(f.text)} — ${f.hint}`)
      }

      const outName = path.basename(file).replace(/\.(tsx?|jsx?)$/, '') + '.codemod.json'
      const outPath = path.join(OUT_DIR, outName)
      fs.writeFileSync(outPath, JSON.stringify({
        file, ns, isClient,
        candidates: edits.map((e) => ({ placeholder: e.placeholder, text: e.originalText, kind: e.kind })),
        fragments,
      }, null, 2))
      console.log(`Report: ${outPath}`)
    }
  }

  if (mode === 'apply') {
    if (!keymapFile || !fs.existsSync(keymapFile)) {
      console.error('--apply requires --keymap <keymap.json>')
      process.exit(1)
    }
    const keymap = JSON.parse(fs.readFileSync(keymapFile, 'utf8'))

    for (const file of files) {
      if (!fs.existsSync(file)) { console.error(`SKIP (not found): ${file}`); continue }
      if (shouldSkip(file)) { console.log(`SKIP (deferred): ${file}`); continue }
      const text = fs.readFileSync(file, 'utf8')
      const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
      const { ns, edits, isClient } = collectEdits(sourceFile, file, en)

      const finalEdits = []
      const missing = []
      for (const e of edits) {
        const km = keymap[e.placeholder]
        if (km === null || km === '__skip__') continue
        if (!km) { missing.push(e.placeholder); continue }
        const isJsx = e.kind.startsWith('jsx-')
        finalEdits.push({
          start: e.start, end: e.end,
          replacement: isJsx ? `{t('${km}')}` : `t('${km}')`,
        })
      }
      if (missing.length > 0) {
        console.error(`⚠️  Missing keymap entries for ${file}: ${missing.join(', ')}`)
        console.error(`Skipping. Fill the keymap (or null to skip) and re-run.`)
        continue
      }

      fs.copyFileSync(file, file + '.bak')
      let out = applyEdits(text, finalEdits)
      if (addHookFlag) out = addHook(out, file, ns, isClient)
      fs.writeFileSync(file, out)
      console.log(`✅ APPLIED: ${file} (${finalEdits.length} substitutions${addHookFlag ? ', hook added' : ''})`)
      if (!addHookFlag) {
        console.log(`   ⚠️  Add manually:`)
        console.log(`     ${isClient ? "import { useTranslations } from 'next-intl'" : "import { getTranslations } from 'next-intl/server'"}`)
        console.log(`     ${isClient ? `const t = useTranslations('${ns}')` : `const t = await getTranslations('${ns}')`}`)
      }
    }
  }
}

main()
