const RANK: Record<string, number> = { nursery: 1, primary: 2, jss: 3, sss: 4 }

export function levelRank(row: { school_level?: string | null; name?: string | null }): number {
  if (row.school_level && RANK[row.school_level]) return RANK[row.school_level]
  const n = String(row.name ?? '').toLowerCase()
  if (/\b(jss|junior)/.test(n)) return 3
  if (/\b(sss|ss\s?\d|senior)/.test(n)) return 4
  if (/\b(primary|basic|grade)/.test(n)) return 2
  if (/\b(nursery|creche|kg|kindergarten|pre-?nursery|reception|early)/.test(n)) return 1
  return 9
}

function numberIn(name: string | null | undefined): number {
  const m = String(name ?? '').match(/(\d+)/)
  return m ? Number(m[1]) : 0
}

type Sortable = { name?: string | null; arm?: string | null; school_level?: string | null; sort_order?: number | null }

// Manual order wins where it has been set. Otherwise: Nursery, Primary, JSS, SSS, then class number, then arm.
export function sortClasses<T extends Sortable>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const ma = a.sort_order ?? null
    const mb = b.sort_order ?? null
    if (ma !== null && mb !== null && ma !== mb) return ma - mb
    if (ma !== null && mb === null) return -1
    if (ma === null && mb !== null) return 1
    const r = levelRank(a) - levelRank(b)
    if (r) return r
    const d = numberIn(a.name) - numberIn(b.name)
    if (d) return d
    return String(a.name ?? '').localeCompare(String(b.name ?? ''), undefined, { numeric: true })
      || String(a.arm ?? '').localeCompare(String(b.arm ?? ''), undefined, { numeric: true })
  })
}