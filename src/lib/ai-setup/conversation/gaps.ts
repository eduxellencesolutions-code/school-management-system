import { type CampusDraft, mergeCampus, campusGate, campusGaps, campusPayload } from '@/lib/ai-setup/campus/campus'

export type StageKey = 'campuses' | 'levels' | 'calendar' | 'classes' | 'assessment' | 'subjects'

export type Draft = {
  campuses?: CampusDraft
  levels?: string[]
  calendar?: {
    session_name?: string
    expected_periods?: number
    set_current?: boolean
    terms?: { name?: string; start_date?: string; end_date?: string }[]
  }
  classes?: { level?: string; name: string; arms?: string[] }[]
  assessment?: {
    name?: string
    components?: { name?: string; max_score?: number; weight?: number }[]
  }
  subjects?: {
    name: string
    code?: string
    levels?: string[]
    classes?: { name: string; arm?: string }[]
  }[]
}

export type Gap = { stage: StageKey; kind: 'missing' | 'conflict'; question: string }

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const clean = <T extends object>(o: T): T => {
  const out: any = {}
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) out[k] = v
  return out
}

export function inferLevel(name: string): string | undefined {
  const n = name.trim().toLowerCase()
  if (/^(jss|js|junior)/.test(n)) return 'jss'
  if (/^(sss|ss|senior)/.test(n)) return 'sss'
  if (/^(nursery|kg|kindergarten|pre|creche|reception)/.test(n)) return 'nursery'
  if (/^(primary|pri|p)\s?\d/.test(n)) return 'primary'
  return undefined
}

function cleanArms(arms: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const a of arms.map((x) => x.trim()).filter(Boolean)) {
    if (!seen.has(norm(a))) { seen.add(norm(a)); out.push(a) }
  }
  return out
}

export function mergeUpdates(draft: Draft, u: Draft): Draft {
  const d: Draft = JSON.parse(JSON.stringify(draft ?? {}))

  if (u.levels?.length) d.levels = Array.from(new Set([...(d.levels ?? []), ...u.levels]))

  if (u.calendar) {
    if (!d.calendar) d.calendar = {}
    const c = d.calendar
    if (u.calendar.session_name?.trim()) c.session_name = u.calendar.session_name.trim()
    if (typeof u.calendar.set_current === 'boolean') c.set_current = u.calendar.set_current
    if (Number.isInteger(u.calendar.expected_periods) && (u.calendar.expected_periods as number) >= 1 && (u.calendar.expected_periods as number) <= 12) {
      c.expected_periods = u.calendar.expected_periods
    }
    if (u.calendar.terms?.length) {
      const terms = c.terms ?? []
      for (const t of u.calendar.terms) {
        const idx = terms.findIndex((x) => x.name && t.name && norm(x.name) === norm(t.name))
        if (idx >= 0) terms[idx] = { ...terms[idx], ...clean(t) }
        else terms.push(clean(t))
      }
      c.terms = terms
    }
  }

  if (u.classes?.length) {
    const list = d.classes ?? []
    for (const c of u.classes) {
      if (!c.name?.trim()) continue
      const idx = list.findIndex((x) => norm(x.name) === norm(c.name))
      const level = c.level ?? inferLevel(c.name)
      if (idx >= 0) {
        if (level) list[idx].level = level
        if (c.arms !== undefined) list[idx].arms = cleanArms(c.arms)
      } else {
        list.push(clean({ name: c.name.trim(), level, arms: c.arms !== undefined ? cleanArms(c.arms) : undefined }) as any)
      }
    }
    d.classes = list
  }

  if (u.assessment) {
    if (!d.assessment) d.assessment = {}
    if (u.assessment.name?.trim()) d.assessment.name = u.assessment.name.trim()
    if (u.assessment.components?.length) d.assessment.components = u.assessment.components.map((c) => clean(c))
  }

  if (u.subjects?.length) {
    const list = d.subjects ?? []
    for (const s of u.subjects) {
      if (!s.name?.trim()) continue
      const idx = list.findIndex((x) => norm(x.name) === norm(s.name))
      if (idx >= 0) {
        if (s.code) list[idx].code = s.code
        if (s.levels?.length) list[idx].levels = s.levels
        if (s.classes?.length) list[idx].classes = s.classes
      } else {
        list.push(clean({ name: s.name.trim(), code: s.code, levels: s.levels, classes: s.classes }) as any)
      }
    }
    d.subjects = list
  }

  if ((u as any).campuses) d.campuses = mergeCampus(d.campuses, (u as any).campuses)

  return d
}

export function findGaps(d: Draft): Gap[] {
  const gaps: Gap[] = []
  const add = (stage: StageKey, kind: Gap['kind'], question: string) => gaps.push({ stage, kind, question })
  const gate = campusGate(d.campuses)
  if (gate) return gate as Gap[]
  gaps.push(...(campusGaps(d.campuses) as Gap[]))

  if (!d.levels?.length) {
    add('levels', 'missing', 'Which levels does your school run: nursery, primary, junior secondary (JSS) or senior secondary (SSS)?')
  }

  const cal = d.calendar
  if (!cal?.session_name) add('calendar', 'missing', 'What is the academic session, for example 2026/2027?')
  if (!cal?.expected_periods) {
    add('calendar', 'missing', 'How many terms does one academic session have in your school, for example 3?')
  } else if (cal.terms && cal.terms.length > cal.expected_periods) {
    add('calendar', 'conflict', `You listed ${cal.terms.length} terms, but a session has ${cal.expected_periods}. Which is correct?`)
  } else if (cal.terms && cal.terms.length > 0 && cal.terms.length < cal.expected_periods) {
    add('calendar', 'missing', `A session has ${cal.expected_periods} terms and I have ${cal.terms.length}. What are the name and end date of each remaining term?`)
  }
  if (!cal?.terms?.length) {
    add('calendar', 'missing', 'What are the terms in that session? Give each term name and its end date.')
  } else {
    cal.terms.forEach((t, i) => {
      const label = t.name || `term ${i + 1}`
      if (!t.name) add('calendar', 'missing', `What is the name of term ${i + 1}?`)
      if (!t.start_date) add('calendar', 'missing', `What is the start date of ${label}? Please give the full date.`)
      if (!t.end_date) add('calendar', 'missing', `What is the end date of ${label}? Please give the full date.`)
      if (t.start_date && t.end_date && t.start_date > t.end_date) {
        add('calendar', 'conflict', `${label} ends before it starts. Which dates are correct?`)
      }
    })
    const dated = cal.terms.filter((t) => t.start_date && t.end_date).sort((a, b) => (a.start_date! < b.start_date! ? -1 : 1))
    for (let i = 1; i < dated.length; i++) {
      if (dated[i - 1].end_date! >= dated[i].start_date!) {
        add('calendar', 'conflict', `${dated[i - 1].name ?? 'A term'} overlaps ${dated[i].name ?? 'the next term'}. Which dates are correct?`)
      }
    }
  }

  if (!d.classes?.length) {
    add('classes', 'missing', 'Which classes does your school have, for example JSS 1, JSS 2, JSS 3?')
  } else {
    for (const c of d.classes) {
      if (!c.level) add('classes', 'missing', `Which level is ${c.name}: nursery, primary, JSS or SSS?`)
      if (c.arms === undefined) add('classes', 'missing', `Does ${c.name} have arms such as A and B? Tell me the arm names, or say it has none.`)
      if (c.level && d.levels?.length && !d.levels.includes(c.level)) {
        add('classes', 'conflict', `${c.name} is a ${c.level.toUpperCase()} class, but that level is not in your list of levels. Should I add it?`)
      }
    }
  }

  const a = d.assessment
  if (!a?.components?.length) {
    add('assessment', 'missing', 'How are scores split in your school, for example CA 40 and Exam 60?')
  } else {
    a.components.forEach((c, i) => {
      if (!c.name) add('assessment', 'missing', `What is component ${i + 1} called?`)
      if (c.max_score === undefined) add('assessment', 'missing', `What is the maximum score for ${c.name ?? `component ${i + 1}`}?`)
    })
    if (a.components.every((c) => c.max_score !== undefined)) {
      const total = a.components.reduce((s, c) => s + (c.weight ?? c.max_score ?? 0), 0)
      if (Math.abs(total - 100) > 0.001) {
        add('assessment', 'conflict', `The score parts add up to ${total}, not 100. Which numbers should I change?`)
      }
    }
    if (!a.name) add('assessment', 'missing', 'What would you like to call this scoring template, for example "CA40 Exam60"?')
  }

  if (!d.subjects?.length) {
    add('subjects', 'missing', 'Which subjects does your school offer, for example Mathematics and English Language?')
  } else {
    for (const s of d.subjects) {
      if (!s.levels?.length && !s.classes?.length) {
        add('subjects', 'missing', `Which levels or classes take ${s.name}?`)
      }
      for (const l of s.levels ?? []) {
        if (d.levels?.length && !d.levels.includes(l)) {
          add('subjects', 'conflict', `${s.name} is set for ${l.toUpperCase()}, which is not one of your levels.`)
        }
      }
      for (const sc of s.classes ?? []) {
        const match = (d.classes ?? []).find((c) => norm(c.name) === norm(sc.name))
        const armOk = !sc.arm || (match?.arms ?? []).some((x) => norm(x) === norm(sc.arm!))
        if (!match || !armOk) {
          add('subjects', 'conflict', `${s.name} refers to ${sc.name}${sc.arm ? ' ' + sc.arm : ''}, which is not in your class list.`)
        }
      }
    }
  }

  return gaps
}

export function toPayloads(d: Draft): Partial<Record<StageKey, any>> {
  const out: Partial<Record<StageKey, any>> = {}
  const cp = campusPayload(d.campuses); if (cp) out.campuses = cp
  if (d.levels?.length) out.levels = { levels: d.levels }
  if (d.calendar?.session_name && d.calendar.terms?.length) {
    out.calendar = {
      session_name: d.calendar.session_name,
      set_current: d.calendar.set_current ?? true,
      expected_periods: d.calendar.expected_periods,
      terms: d.calendar.terms.map((t) => clean({ name: t.name, start_date: t.start_date, end_date: t.end_date })),
    }
  }
  if (d.classes?.length) {
    out.classes = { classes: d.classes.map((c) => ({ level: c.level, name: c.name, arms: c.arms ?? [] })) }
  }
  if (d.assessment?.name && d.assessment.components?.length) {
    out.assessment = {
      name: d.assessment.name,
      components: d.assessment.components.map((c) => clean({ name: c.name, max_score: c.max_score, weight: c.weight })),
    }
  }
  if (d.subjects?.length) {
    out.subjects = {
      subjects: d.subjects.map((s) => clean({ name: s.name, code: s.code, levels: s.levels ?? [], classes: s.classes ?? [] })),
      assessment_template_name: d.assessment?.name,
    }
  }
  return out
}
