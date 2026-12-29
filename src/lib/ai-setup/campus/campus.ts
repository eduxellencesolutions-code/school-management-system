import { z } from 'zod'

export const POLICY_KEYS = ['calendar', 'grading', 'curriculum', 'admissions', 'fees'] as const
export type PolicyKey = (typeof POLICY_KEYS)[number]
export type CampusItem = { name: string; code?: string; city?: string; country?: string; address?: string; phone?: string; email?: string; is_main?: boolean }
export type CampusDraft = {
  required?: boolean
  mode?: 'single' | 'multi'
  count?: number
  items?: CampusItem[]
  no_main?: boolean
  policies?: Partial<Record<PolicyKey, 'shared' | 'campus'>>
  transfers?: boolean
}
export type CampusGap = { stage: 'campuses'; kind: 'missing' | 'conflict'; question: string }

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const clean = <T extends object>(o: T): T => {
  const out: any = {}
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') out[k] = v
  return out
}
const text = (max: number, min = 1) => z.string().trim().min(min).max(max)
const pol = z.enum(['shared', 'campus'])

export const campusTurn = z.object({
  mode: z.enum(['single', 'multi']).optional(),
  count: z.number().int().min(2).max(30).optional(),
  items: z.array(z.object({
    name: z.string().min(1), code: z.string().optional(), city: z.string().optional(), country: z.string().optional(),
    address: z.string().optional(), phone: z.string().optional(), email: z.string().optional(), is_main: z.boolean().optional(),
  })).optional(),
  no_main: z.boolean().optional(),
  policies: z.object({ calendar: pol.optional(), grading: pol.optional(), curriculum: pol.optional(), admissions: pol.optional(), fees: pol.optional() }).optional(),
  transfers: z.boolean().optional(),
})

export const campusStageSchema = z
  .object({
    mode: z.enum(['single', 'multi']),
    campuses: z.array(z.object({
      name: text(120, 2), code: text(12).optional(), city: text(80).optional(), country: text(80).optional(),
      address: text(240).optional(), phone: text(40).optional(), email: text(120).optional(), is_main: z.boolean().optional(),
    })).max(30).default([]),
    policies: z.object({ calendar: pol.optional(), grading: pol.optional(), curriculum: pol.optional(), admissions: pol.optional(), fees: pol.optional() }).default({}),
    transfers: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.mode === 'multi' && v.campuses.length < 2) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Multiple campuses needs at least two campuses', path: ['campuses'] })
    if (v.mode === 'single' && v.campuses.length > 1) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A single campus cannot list several campuses', path: ['campuses'] })
    if (v.campuses.filter((c) => c.is_main).length > 1) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Only one campus can be the main campus', path: ['campuses'] })
    const names = new Set<string>(), codes = new Set<string>()
    for (const c of v.campuses) {
      if (names.has(norm(c.name))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${c.name} is listed twice`, path: ['campuses'] })
      names.add(norm(c.name))
      if (c.code) {
        if (codes.has(norm(c.code))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Code ${c.code} is used twice`, path: ['campuses'] })
        codes.add(norm(c.code))
      }
    }
  })

export function mergeCampus(prev: CampusDraft | undefined, u: Partial<CampusDraft> | undefined): CampusDraft | undefined {
  if (!u) return prev
  const d: CampusDraft = { ...(prev ?? {}) }
  if (u.mode) d.mode = u.mode
  if (u.count) d.count = u.count
  if (typeof u.no_main === 'boolean') d.no_main = u.no_main
  if (u.items?.length) {
    const list = [...(d.items ?? [])]
    for (const it of u.items) {
      if (!it.name?.trim()) continue
      const idx = list.findIndex((x) => norm(x.name) === norm(it.name) || (it.code && x.code && norm(x.code) === norm(it.code)))
      if (idx >= 0) list[idx] = { ...list[idx], ...clean(it), name: list[idx].name }
      else list.push(clean({ ...it, name: it.name.trim() }) as CampusItem)
    }
    d.items = list
  }
  if (u.policies) d.policies = { ...(d.policies ?? {}), ...clean(u.policies) }
  if (typeof u.transfers === 'boolean') d.transfers = u.transfers
  return d
}

const Q = (question: string, kind: CampusGap['kind'] = 'missing'): CampusGap => ({ stage: 'campuses', kind, question })

export function campusGate(c: CampusDraft | undefined): CampusGap[] | null {
  if (c?.required && !c.mode) return [Q('Does your institution operate from one campus or multiple campuses?')]
  return null
}

const POLICY_Q: Record<PolicyKey, string> = {
  calendar: 'Do all your campuses follow the same academic calendar, or does each campus have its own?',
  grading: 'Do all campuses use the same grading and assessment policies?',
  curriculum: 'Do the campuses share the same subjects, programmes and curricula?',
  admissions: 'Are admissions and enrolment managed centrally, or by each campus?',
  fees: 'Are fees managed centrally, or set by each campus?',
}

export function campusGaps(c: CampusDraft | undefined): CampusGap[] {
  if (!c || c.mode !== 'multi') return []
  const gaps: CampusGap[] = []
  const items = c.items ?? []
  if (!c.count && items.length < 2) gaps.push(Q('How many campuses do you currently operate?'))
  if (c.count && items.length > c.count) gaps.push(Q(`You said ${c.count} campuses but listed ${items.length}. Which is correct?`, 'conflict'))
  else if (items.length < Math.max(2, c.count ?? 0)) gaps.push(Q(`Please give the name, a short code (for example AZR) and the town or city of ${items.length ? 'each remaining campus' : 'each campus'}.`))
  for (const it of items) {
    if (!it.code) gaps.push(Q(`What short code should ${it.name} use? Two to six letters, for example AZR.`))
    if (!it.city) gaps.push(Q(`Which town or city is ${it.name} in?`))
  }
  const codes = items.map((i) => (i.code ? norm(i.code) : '')).filter(Boolean)
  if (new Set(codes).size < codes.length) gaps.push(Q('Two campuses share the same short code. Each campus needs its own.', 'conflict'))
  if (items.filter((i) => i.is_main).length > 1) gaps.push(Q('More than one campus is marked as main. Which one is the main campus?', 'conflict'))
  else if (items.length >= 2 && !items.some((i) => i.is_main) && !c.no_main) gaps.push(Q('Which campus is the main (headquarters) campus? Say there is none if that applies.'))
  for (const k of POLICY_KEYS) if (!c.policies?.[k]) gaps.push(Q(POLICY_Q[k]))
  if (typeof c.transfers !== 'boolean') gaps.push(Q('Can students transfer between your campuses?'))
  return gaps
}

export function campusPayload(c: CampusDraft | undefined) {
  if (!c?.mode) return undefined
  const multi = c.mode === 'multi'
  const list = multi ? (c.items ?? []) : (c.items ?? []).slice(0, 1)
  return {
    mode: c.mode,
    campuses: list.map((i) => clean({ ...i, code: i.code?.toUpperCase() })),
    policies: multi ? (c.policies ?? {}) : {},
    transfers: multi ? c.transfers : undefined,
  }
}

export const CAMPUS_RULES = [
  '- Campuses: add a "campuses" update only when the administrator talks about campuses. "mode" is "single" for one campus and "multi" for several. Use the exact campus names given. Give a "code", city, country, address, phone or email only if the administrator states it. Never invent them.',
  '- Campus "policies" use "shared" when every campus follows one central arrangement and "campus" when each campus decides for itself. For admissions and fees, "shared" means managed centrally. Record a policy only when the administrator answers it. "transfers" is true when students may move between campuses. Set "no_main" to true only if they say there is no main campus.',
]
export const CAMPUS_SHAPE = 'Inside "updates" you may also add: "campuses"?: {"mode"?: "single"|"multi", "count"?: number, "items"?: [{"name": string, "code"?: string, "city"?: string, "country"?: string, "address"?: string, "phone"?: string, "email"?: string, "is_main"?: boolean}], "no_main"?: boolean, "policies"?: {"calendar"?: "shared"|"campus", "grading"?: "shared"|"campus", "curriculum"?: "shared"|"campus", "admissions"?: "shared"|"campus", "fees"?: "shared"|"campus"}, "transfers"?: boolean}.'