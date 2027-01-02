const fs = require('fs'), path = require('path')
const re = /\u00c3[\u0080-\u00bf]|\u00e2\u20ac|\u00c2[\u0080-\u00bf]/g
const out = []
const walk = (d) => {
  for (const f of fs.readdirSync(d)) {
    const q = path.join(d, f)
    const st = fs.statSync(q)
    if (st.isDirectory()) { if (!/node_modules|\.next|\.git/.test(f)) walk(q) }
    else if (/\.(ts|tsx|json)$/.test(f)) {
      const n = (fs.readFileSync(q, 'utf8').match(re) || []).length
      if (n) out.push(n + '  ' + q)
    }
  }
}
walk('src'); walk('messages')
console.log(out.length ? out.join('\n') : 'no mojibake found')