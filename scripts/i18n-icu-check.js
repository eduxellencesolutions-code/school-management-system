const fs = require('fs'), path = require('path')
let bad = 0, total = 0
const walkJson = (v, p, file) => {
  if (typeof v === 'string') { total++; if (/'[{}]/.test(v.replace(/'\{[A-Z_]+\}'/g, ''))) { bad++; console.log(file + '  ' + p + '  ->  ' + v.slice(0, 90)) } }
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) walkJson(v[k], p ? p + '.' + k : k, file)
}
const walk = (d) => { for (const f of fs.readdirSync(d)) { const q = path.join(d, f); if (fs.statSync(q).isDirectory()) walk(q); else if (f.endsWith('.json')) walkJson(JSON.parse(fs.readFileSync(q, 'utf8').replace(/^\uFEFF/, '')), '', q) } }
walk('messages')
console.log(bad ? bad + ' message(s) with an apostrophe before a brace (placeholder may be swallowed) of ' + total : 'ICU apostrophe check: OK (' + total + ' messages)')