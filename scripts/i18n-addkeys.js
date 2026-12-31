const fs = require('fs')
const [ns, ...pairs] = process.argv.slice(2)
if (!ns || !pairs.length) { console.log('Usage: node scripts/i18n-addkeys.js <namespace> key=English text ...'); process.exit(1) }
const p = 'messages/en.json'
const en = JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''))
en.auto = en.auto || {}
en.auto[ns] = en.auto[ns] || {}
for (const pair of pairs) { const i = pair.indexOf('='); en.auto[ns][pair.slice(0, i)] = pair.slice(i + 1) }
fs.writeFileSync(p, JSON.stringify(en, null, 2) + '\n', 'utf8')
console.log('added', pairs.length, 'keys to auto.' + ns)