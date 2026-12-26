export type CsvRow = Record<string, string>

export function parseCsv(input: string): { headers: string[]; rows: CsvRow[] } {
  const text = input.replace(/^\uFEFF/, '')
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const delim = firstLine.includes('\t') ? '\t' : firstLine.split(';').length > firstLine.split(',').length ? ';' : ','
  const records: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ } else inQuotes = false
      } else cell += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === delim) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some(c => c.trim() !== '')) records.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some(c => c.trim() !== '')) records.push(row)
  if (records.length === 0) return { headers: [], rows: [] }
  const headers = records[0].map(h => h.trim())
  const rows = records.slice(1).map(r => {
    const o: CsvRow = {}
    headers.forEach((h, idx) => { if (h) o[h] = (r[idx] ?? '').trim() })
    return o
  })
  return { headers, rows }
}

export function field(row: CsvRow, aliases: string[]): string {
  const want = aliases.map(a => a.toLowerCase())
  for (const [k, v] of Object.entries(row)) {
    if (want.includes(k.trim().toLowerCase())) return v
  }
  return ''
}