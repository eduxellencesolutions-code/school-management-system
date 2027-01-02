const fs = require('fs')
try {
  for (const l of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
} catch {}
const KEY = process.env.DEEPL_API_KEY
const HOST = KEY && KEY.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com'
const GLOSSARY_ID = process.env.DEEPL_GLOSSARY_ID
const fallback = process.argv.includes('--en-fallback')
const LANGS = { fr: 'FR', es: 'ES' }
const read = p => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''))
const en = read('messages/en.json')
const flat = (o, p = '') => Object.entries(o || {}).flatMap(([k, v]) => v && typeof v === 'object' ? flat(v, p + k + '.') : [[p + k, String(v)]])
const setDeep = (o, dotted, v) => { const parts = dotted.split('.'); let c = o; parts.slice(0, -1).forEach(k => c = c[k] = c[k] || {}); c[parts[parts.length - 1]] = v }
const vars = s => (s.match(/\{[A-Za-z0-9_]+\}/g) || []).sort().join(',')
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const protect = s => esc(s).replace(/\{([A-Za-z0-9_]+)\}/g, '<x>$1</x>')
const restore = s => unesc(s.replace(/<x>\s*([A-Za-z0-9_]+)\s*<\/x>/g, '{$1}'))
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function deepl(texts, target) {
  const body = { text: texts.map(protect), source_lang: 'EN', target_lang: target, formality: 'prefer_more', tag_handling: 'xml', ignore_tags: ['x'] }
  if (GLOSSARY_ID) body.glossary_id = GLOSSARY_ID
  const res = await fetch(`${HOST}/v2/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `DeepL-Auth-Key ${KEY}` },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + (await res.text()).slice(0, 200))
  return (await res.json()).translations.map(t => restore(t.text))
}

;(async () => {
  if (!fallback && !KEY) { console.log('DEEPL_API_KEY not found in .env.local. Add it, or run with --en-fallback'); process.exit(1) }
  const src = flat(en.auto)
  for (const [code, target] of Object.entries(LANGS)) {
    const p = `messages/${code}.json`
    const tgt = read(p)
    tgt.auto = tgt.auto || {}
    const have = new Set(flat(tgt.auto).map(([k]) => k))
    const todo = src.filter(([k]) => !have.has(k))
    console.log(code, 'to translate:', todo.length)
    let english = 0
    for (let i = 0; i < todo.length; i += 40) {
      const chunk = todo.slice(i, i + 40)
      let out = null
      if (!fallback) {
        for (let attempt = 0; attempt < 3 && !out; attempt++) {
          try { out = await deepl(chunk.map(([, v]) => v), target) }
          catch (e) { console.log('retry:', e.message); await sleep(1500 * (attempt + 1)) }
        }
      }
      chunk.forEach(([k, v], j) => {
        const t = out && out[j]
        const ok = t && t.trim() && vars(t) === vars(v)
        if (!ok && !fallback) { english++; console.log('  kept English:', k) }
        setDeep(tgt.auto, k, ok ? t : v)
      })
      fs.writeFileSync(p, JSON.stringify(tgt, null, 2) + '\n', 'utf8')
      process.stdout.write('.')
    }
    console.log(`\n${code} done. Kept English: ${english}`)
  }
})()