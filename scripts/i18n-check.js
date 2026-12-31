const fs = require('fs')
const read = p => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''))
const flat = (o, p = '') => Object.entries(o || {}).flatMap(([k, v]) => v && typeof v === 'object' && !Array.isArray(v) ? flat(v, p + k + '.') : [[p + k, JSON.stringify(v)]])
const vars = s => (s.match(/\{[A-Za-z0-9_]+\}/g) || []).sort().join(',')
let bad = 0
for (const [dir, label] of [['messages/', 'main'], ['messages/personal/', 'personal'], ['messages/setupFlow/', 'setupFlow']]) {
  const base = new Map(flat(read(dir + 'en.json')))
  for (const code of ['fr', 'es']) {
    const other = new Map(flat(read(dir + code + '.json')))
    const missing = [...base.keys()].filter(k => !other.has(k))
    const extra = [...other.keys()].filter(k => !base.has(k))
    const badVars = [...base.keys()].filter(k => other.has(k) && !/, (select|plural|selectordinal),/.test(base.get(k)) && vars(base.get(k)) !== vars(other.get(k)))
    console.log(`${label} ${code}: missing ${missing.length}, extra ${extra.length}, placeholder mismatches ${badVars.length}`)
    missing.slice(0, 10).forEach(k => console.log('   missing', k))
    badVars.slice(0, 10).forEach(k => console.log('   placeholders', k))
    if (missing.length || badVars.length) bad++
  }
}
process.exit(bad ? 1 : 0)