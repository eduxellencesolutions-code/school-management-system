// Shared filter handling for the history page and its CSV export.
export const HISTORY_STATUSES = ['queued', 'submitted', 'delivered', 'failed'] as const

export interface HistoryFilters { status: string; from: string; to: string; q: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/

export function parseHistoryFilters(sp: Record<string, string | undefined>): HistoryFilters {
  const status = (HISTORY_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as string) : ''
  const from = DATE.test(sp.from ?? '') ? (sp.from as string) : ''
  const to = DATE.test(sp.to ?? '') ? (sp.to as string) : ''
  const q = (sp.q ?? '').replace(/[^a-zA-Z0-9+ ]/g, '').trim().slice(0, 40)
  return { status, from, to, q }
}

// `contactIds` are contacts whose name matched the search text.
export function applyHistoryFilters(query: any, f: HistoryFilters, contactIds: string[]) {
  if (f.status) query = query.eq('status', f.status)
  if (f.from) query = query.gte('created_at', `${f.from}T00:00:00.000Z`)
  if (f.to) {
    const end = new Date(`${f.to}T00:00:00.000Z`)
    end.setUTCDate(end.getUTCDate() + 1)
    query = query.lt('created_at', end.toISOString())
  }
  if (f.q) {
    const parts = [`recipient_e164.ilike.%${f.q}%`]
    if (contactIds.length) parts.push(`contact_id.in.(${contactIds.join(',')})`)
    query = query.or(parts.join(','))
  }
  return query
}

export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // stops spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`
}
