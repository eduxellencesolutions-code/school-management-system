const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')
const mp = 'messages/en.json'
const msg = JSON.parse(rd(mp).replace(/^\uFEFF/, ''))
msg.auto = msg.auto || {}
msg.auto.seo = { ...(msg.auto.seo || {}), schoolTeamTitle: 'School team', sitePreviewTitle: 'Website preview' }
const bns = 'dashboardClassWorkspaceBroadsheetExportButtons'
msg.auto[bns] = { ...(msg.auto[bns] || {}), broadsheetSheet: 'Broadsheet' }
wr(mp, JSON.stringify(msg, null, 2) + '\n')

const IMP = "import { getTranslations as getSeoTx } from 'next-intl/server'\n"
const gen = (key) => "export async function generateMetadata(): Promise<Metadata> {\n  const tx = await getSeoTx('auto.seo')\n  return { title: tx('" + key + "'), robots: { index: false, follow: false } }\n}"
const edits = [
  ['src/app/school-team/page.tsx', "export const metadata: Metadata = { title: 'School team', robots: { index: false, follow: false } }", gen('schoolTeamTitle'), IMP],
  ['src/app/school-team/[id]/page.tsx', "export const metadata: Metadata = { title: 'School team', robots: { index: false, follow: false } }", gen('schoolTeamTitle'), IMP],
  ['src/app/site/preview/page.tsx', "export const metadata: Metadata = { title: 'Website preview', robots: { index: false, follow: false } }", gen('sitePreviewTitle'), IMP],
  ['src/app/(dashboard)/class-workspace/broadsheet/ExportButtons.tsx', "XLSX.utils.book_append_sheet(wb, ws, 'Broadsheet')", "XLSX.utils.book_append_sheet(wb, ws, tx('broadsheetSheet'))", ''],
]
for (const [f, a, b, imp] of edits) {
  let s = rd(f)
  if (!s.includes(a)) { console.log('  NOT FOUND (or done):', f); continue }
  s = s.split(a).join(b)
  if (imp) s = s.replace(/^import /m, () => imp + 'import ')
  wr(f, s)
  console.log('edited', f)
}