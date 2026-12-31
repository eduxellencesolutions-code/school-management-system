const fs = require('fs')
const f = 'src/app/(dashboard)/class-workspace/broadsheet/ExportButtons.tsx'
let s = fs.readFileSync(f, 'utf8')
const a = "XLSX.utils.book_append_sheet(wb, ws, 'Broadsheet')"
if (s.includes(a)) {
  s = s.split(a).join("XLSX.utils.book_append_sheet(wb, ws, tx('broadsheetSheet'))")
  fs.writeFileSync(f, s, 'utf8')
  console.log('edited', f)
} else {
  console.log('NOT FOUND. Lines mentioning book_append_sheet:')
  s.split('\n').forEach((l, i) => { if (l.includes('book_append_sheet')) console.log(i + 1, l.trim()) })
}
const mp = 'messages/en.json'
const m = JSON.parse(fs.readFileSync(mp, 'utf8').replace(/^\uFEFF/, ''))
const ns = 'dashboardClassWorkspaceBroadsheetExportButtons'
m.auto = m.auto || {}
m.auto[ns] = { ...(m.auto[ns] || {}), broadsheetSheet: 'Broadsheet' }
fs.writeFileSync(mp, JSON.stringify(m, null, 2) + '\n', 'utf8')