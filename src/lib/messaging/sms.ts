// Shared (browser and server). Works out how many SMS parts a message needs.
const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
const GSM_EXTENDED = '^{}\\[~]|€' // these count as two characters

export const MAX_SEGMENTS = 4

export interface SmsAnalysis {
  encoding: 'gsm' | 'unicode'
  segmentType: 'standard' | 'unicode'
  units: number
  perPart: number
  segments: number
}

export function analyseSms(text: string): SmsAnalysis {
  let units = 0
  let gsm = true
  for (const ch of text) {
    if (GSM_BASIC.includes(ch)) units += 1
    else if (GSM_EXTENDED.includes(ch)) units += 2
    else { gsm = false; break }
  }
  if (gsm) {
    const single = units <= 160
    return { encoding: 'gsm', segmentType: 'standard', units, perPart: single ? 160 : 153, segments: Math.max(1, single ? 1 : Math.ceil(units / 153)) }
  }
  const len = text.length // UCS-2 counts UTF-16 units
  const single = len <= 70
  return { encoding: 'unicode', segmentType: 'unicode', units: len, perPart: single ? 70 : 67, segments: Math.max(1, single ? 1 : Math.ceil(len / 67)) }
}

// ---- Merge fields -------------------------------------------------------
export const MERGE_FIELDS = [
  { token: 'parent_name', label: 'Parent name' },
  { token: 'school_name', label: 'School name' },
  { token: 'student_name', label: 'Student name' },
  { token: 'class', label: 'Class' },
  { token: 'optout_link', label: 'Opt-out link' },
] as const

// Promotion and General messages always carry an opt-out link. Other types may add {optout_link} themselves.
export const OPTOUT_PURPOSES = ['marketing', 'general']
export const OPTOUT_PREVIEW = 'https://results.eduxellence.org/o/' + 'x'.repeat(33) // same length as a real link, for previews only

export function withOptOut(body: string, purpose: string): string {
  if (!body.trim() || !OPTOUT_PURPOSES.includes(purpose)) return body
  if (/\{optout_link\}/i.test(body)) return body
  return `${body.trimEnd()}\nOpt out: {optout_link}`
}

const KNOWN = new Set<string>(MERGE_FIELDS.map((f) => f.token))
const TOKEN_RE = /\{([a-zA-Z_]+)\}/g

export function findUnknownFields(template: string, allowed?: readonly string[]): string[] {
  const known = allowed ? new Set<string>(allowed) : KNOWN
  const bad = new Set<string>()
  for (const m of template.matchAll(TOKEN_RE)) if (!known.has(m[1].toLowerCase())) bad.add(m[1])
  return Array.from(bad)
}

export function renderTemplate(
  template: string,
  vars: Record<string, string | undefined | null>,
  allowed?: readonly string[],
): { text: string; missing: string[] } {
  const known = allowed ? new Set<string>(allowed) : KNOWN
  const missing: string[] = []
  const text = template.replace(TOKEN_RE, (whole, name: string) => {
    const key = name.toLowerCase()
    if (!known.has(key)) return whole
    const v = (vars[key] ?? '').toString().trim()
    if (!v) { missing.push(key); return whole }
    return v
  })
  return { text, missing }
}

export interface RecipientLearner { id?: string; n: string; g: string | null; gn: string | null }

export function joinNames(list: string[]): string {
  const items = Array.from(new Set(list.map((x) => x.trim()).filter(Boolean)))
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

// groupIds: when sending to chosen classes, only those classes' students are named.
export function mergeVars(
  r: { name: string; learners: RecipientLearner[] },
  groupIds: string[] | null,
  schoolName: string,
): Record<string, string> {
  const set = groupIds ? new Set(groupIds) : null
  const ls = set ? r.learners.filter((l) => l.g && set.has(l.g)) : r.learners
  return {
    parent_name: r.name,
    school_name: schoolName,
    student_name: joinNames(ls.map((l) => l.n)),
    class: joinNames(ls.map((l) => l.gn ?? '')),
    optout_link: OPTOUT_PREVIEW, // the server replaces this with the contact's real link
  }
}
