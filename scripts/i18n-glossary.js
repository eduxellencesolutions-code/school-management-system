const fs = require('fs')
try {
  for (const l of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
} catch {}
const KEY = process.env.DEEPL_API_KEY
const HOST = KEY.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com'
const terms = {
  fr: [['Teaching unit', "Unité d'enseignement"], ['Report card', 'Bulletin'], ['Transcript', 'Relevé de notes'], ['Term', 'Trimestre'], ['Semester', 'Semestre'], ['Academic session', 'Année académique'], ['Programme', 'Filière'], ['Faculty', 'Faculté'], ['Class', 'Classe'], ['Invoice', 'Facture'], ['Fees', 'Frais de scolarité']],
  es: [['Teaching unit', 'Unidad de enseñanza'], ['Report card', 'Boletín de calificaciones'], ['Transcript', 'Expediente académico'], ['Term', 'Trimestre'], ['Semester', 'Semestre'], ['Academic session', 'Año académico'], ['Programme', 'Programa'], ['Faculty', 'Facultad'], ['Class', 'Clase'], ['Invoice', 'Factura'], ['Fees', 'Tasas escolares']],
}
const tsv = l => terms[l].map(([a, b]) => a + '\t' + b).join('\n')
;(async () => {
  const res = await fetch(`${HOST}/v3/glossaries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `DeepL-Auth-Key ${KEY}` },
    body: JSON.stringify({ name: 'Eduxellence', dictionaries: ['fr', 'es'].map(l => ({ source_lang: 'en', target_lang: l, entries: tsv(l), entries_format: 'tsv' })) }),
  })
  const text = await res.text()
  console.log(res.status, text.slice(0, 400))
})()