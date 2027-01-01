const fs = require('fs')
const fp = 'src/app/(dashboard)/reports/requests/page.tsx'
let s = fs.readFileSync(fp, 'utf8')
if (s.includes('schoolPaid')) console.log('SKIP (done)')
else {
  const impA = "import ClassPaymentPanel from './ClassPaymentPanel'"
  const stA = 'const statusOf = (r: any) => entMap.get(`${r.group_id}|${r.term_id}`) ?? r.status'
  const panA = '<ClassPaymentPanel classes={payable} />'
  if (![impA, stA, panA].every((a) => s.includes(a))) console.log('  anchors not found')
  else {
    s = s.split(impA).join(impA + "\nimport AutoRefresh from './AutoRefresh'\nimport { hasActiveResultAccess } from '@/lib/billing/engine'")
    s = s.split(stA).join([
      "let schoolPaid = false",
      "  try { schoolPaid = await hasActiveResultAccess(orgId) } catch {}",
      "  const statusOf = (r: any) => {",
      "    const ent = entMap.get(`${r.group_id}|${r.term_id}`)",
      "    if (ent) return ent",
      "    if (schoolPaid && r.term_id === list[0]?.term_id && ['submitted', 'awaiting_payment'].includes(r.status)) return 'covered'",
      "    return r.status",
      "  }"
    ].join('\n'))
    s = s.split(panA).join(panA + "\n      <AutoRefresh active={payable.length > 0} />")
    fs.writeFileSync(fp, s, 'utf8')
    console.log('requests page patched')
  }
}