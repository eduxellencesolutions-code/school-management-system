const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')

const fp = 'src/components/billing/K12BillingPanel.tsx'
let s = rd(fp)
if (s.includes('!paidAccess &&')) console.log('SKIP panel (done)')
else {
  const startRe = /<div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-900">\s*<Info className="w-5 h-5 text-blue-600 inline mr-2" \/>/
  const endRe = /\{t\("trustNoAutoRenew"\)\}<\/span>\s*<\/div>/
  const foundingA = '{founding && ('
  if (!startRe.test(s) || !endRe.test(s) || !s.includes(foundingA)) console.log('  panel anchors not found')
  else {
    s = s.replace(startRe, (m) => '{!paidAccess && (\n        <>\n      ' + m)
    s = s.replace(endRe, (m) => m + '\n        </>\n      )}')
    s = s.replace(foundingA, '{founding && !paidAccess && (')
    wr(fp, s)
    console.log('panel: checkout blocks now hide when paid')
  }
}

const tr = {
  fr: { paidTitle: 'Paiement re\u00e7u', paidUntilDate: "Vous pouvez g\u00e9n\u00e9rer les r\u00e9sultats jusqu'au {date}.", paidGenerate: 'Vous pouvez maintenant g\u00e9n\u00e9rer les r\u00e9sultats.' },
  es: { paidTitle: 'Pago recibido', paidUntilDate: 'Puede generar los resultados hasta el {date}.', paidGenerate: 'Ya puede generar los resultados.' },
}
for (const loc of Object.keys(tr)) {
  const p = `messages/${loc}.json`
  const m = JSON.parse(rd(p).replace(/^\uFEFF/, ''))
  m.k12Bill = { ...m.k12Bill, ...tr[loc] }
  wr(p, JSON.stringify(m, null, 2) + '\n')
}
console.log('fr/es keys added')