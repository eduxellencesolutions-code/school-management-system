import { type CampusDraft, mergeCampus, campusGate, campusGaps, campusPayload } from '@/lib/ai-setup/campus/campus'

export type UniStageKey = 'campuses' | 'structure' | 'calendar' | 'cohorts'

export type UniDraft = {
  campuses?: CampusDraft
  faculties?: { name: string; code?: string }[]
  departments?: { name: string; code?: string; faculty?: string }[]
  programmes?: { name: string; code?: string; department?: string; degree_type?: string; duration_years?: number; min_credit_units?: number }[]
  calendar?: {
    session_name?: string
    expected_periods?: number
    set_current?: boolean
    terms?: { name?: string; start_date?: string; end_date?: string }[]
  }
  cohorts?: { levels?: string[]; terms?: string[]; programmes?: string[]; session?: string }
  skip?: UniStageKey[]
}

export type UniGap = { stage: UniStageKey; kind: 'missing' | 'conflict'; question: string }

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const clean = <T extends object>(o: T): T => {
  const out: any = {}
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) out[k] = v
  return out
}
const uniq = (a: string[]) => {
  const seen = new Set<string>()
  return a.map((x) => x.trim()).filter((x) => x && !seen.has(norm(x)) && seen.add(norm(x)))
}

function mergeNamed<T extends { name: string }>(list: T[] | undefined, incoming: T[] | undefined): T[] | undefined {
  if (!incoming?.length) return list
  const out = [...(list ?? [])]
  for (const it of incoming) {
    if (!it.name?.trim()) continue
    const idx = out.findIndex((x) => norm(x.name) === norm(it.name))
    if (idx >= 0) out[idx] = { ...out[idx], ...clean(it), name: out[idx].name }
    else out.push(clean({ ...it, name: it.name.trim() }))
  }
  return out
}

export function mergeUniUpdates(draft: UniDraft, u: UniDraft): UniDraft {
  const d: UniDraft = JSON.parse(JSON.stringify(draft ?? {}))
  const f = mergeNamed(d.faculties, u.faculties)
  const dp = mergeNamed(d.departments, u.departments)
  const pr = mergeNamed(d.programmes, u.programmes)
  if (f) d.faculties = f
  if (dp) d.departments = dp
  if (pr) d.programmes = pr

  if (u.calendar) {
    const c = (d.calendar ??= {})
    if (u.calendar.session_name?.trim()) c.session_name = u.calendar.session_name.trim()
    if (typeof u.calendar.set_current === 'boolean') c.set_current = u.calendar.set_current
    if (Number.isInteger(u.calendar.expected_periods) && (u.calendar.expected_periods as number) >= 1 && (u.calendar.expected_periods as number) <= 12) c.expected_periods = u.calendar.expected_periods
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

  if (u.cohorts) {
    const c = (d.cohorts ??= {})
    if (u.cohorts.levels?.length) c.levels = uniq(u.cohorts.levels)
    if (u.cohorts.terms?.length) c.terms = uniq(u.cohorts.terms)
    if (u.cohorts.programmes?.length) c.programmes = uniq(u.cohorts.programmes)
    if (u.cohorts.session?.trim()) c.session = u.cohorts.session.trim()
  }

  const skip = new Set<UniStageKey>(d.skip ?? [])
  for (const s of u.skip ?? []) skip.add(s)
  if (u.faculties?.length || u.departments?.length || u.programmes?.length) skip.delete('structure')
  if (u.calendar) skip.delete('calendar')
  if (u.cohorts) skip.delete('cohorts')
  d.skip = Array.from(skip)
  if ((u as any).campuses) d.campuses = mergeCampus(d.campuses, (u as any).campuses)
  return d
}

export function findUniGaps(d: UniDraft): UniGap[] {
  const gaps: UniGap[] = []
  const add = (stage: UniStageKey, kind: UniGap['kind'], question: string) => gaps.push({ stage, kind, question })
  const gate = campusGate(d.campuses)
  if (gate) return gate as UniGap[]
  gaps.push(...(campusGaps(d.campuses) as UniGap[]))
  const skip = new Set(d.skip ?? [])
  const fac = d.faculties ?? []
  const dep = d.departments ?? []
  const prog = d.programmes ?? []

  if (!skip.has('structure')) {
    if (!fac.length && !dep.length && !prog.length) {
      add('structure', 'missing', 'What faculties and departments does your institution have, and which programmes does each department offer? If these are already set up, tell me and I will skip this step.')
    } else {
      const keys = (xs: { name: string; code?: string }[]) => new Set(xs.flatMap((x) => [norm(x.name), x.code ? norm(x.code) : '']).filter(Boolean))
      const facKeys = keys(fac)
      const depKeys = keys(dep)
      for (const x of dep) {
        if (!x.faculty) add('structure', 'missing', `Which faculty does ${x.name} belong to?`)
        else if (fac.length && !facKeys.has(norm(x.faculty))) add('structure', 'conflict', `${x.name} is placed under "${x.faculty}", which is not in your list of faculties. Which faculty is correct?`)
      }
      for (const p of prog) {
        if (!p.department) add('structure', 'missing', `Which department offers ${p.name}?`)
        else if (dep.length && !depKeys.has(norm(p.department))) add('structure', 'conflict', `${p.name} is placed under "${p.department}", which is not in your list of departments. Which department is correct?`)
      }
    }
  }

  const cal = d.calendar
  if (!skip.has('calendar')) {
    if (!cal?.session_name) add('calendar', 'missing', 'What is the academic session, for example 2026/2027? If it is already set up, tell me and I will skip this step.')
    if (!cal?.expected_periods) {
      add('calendar', 'missing', 'How many semesters does one academic session have in your institution, for example 2? Say so if you use trimesters, terms or modules.')
    } else if (cal.terms && cal.terms.length > cal.expected_periods) {
      add('calendar', 'conflict', `You listed ${cal.terms.length} semesters, but a session has ${cal.expected_periods}. Which is correct?`)
    } else if (cal.terms && cal.terms.length > 0 && cal.terms.length < cal.expected_periods) {
      add('calendar', 'missing', `A session has ${cal.expected_periods} semesters and I have ${cal.terms.length}. What are the name and end date of each remaining semester?`)
    }
    if (!cal?.terms?.length) {
      add('calendar', 'missing', 'What are the semesters in that session? Give each semester name and its end date.')
    } else {
      cal.terms.forEach((t, i) => {
        const label = t.name || `semester ${i + 1}`
        if (!t.name) add('calendar', 'missing', `What is the name of semester ${i + 1}?`)
        if (!t.start_date) add('calendar', 'missing', `What is the start date of ${label}? Please give the full date.`)
        if (!t.end_date) add('calendar', 'missing', `What is the end date of ${label}? Please give the full date.`)
        if (t.start_date && t.end_date && t.start_date > t.end_date) add('calendar', 'conflict', `${label} ends before it starts. Which dates are correct?`)
      })
      const dated = cal.terms.filter((t) => t.start_date && t.end_date).sort((a, b) => (a.start_date! < b.start_date! ? -1 : 1))
      for (let i = 1; i < dated.length; i++) {
        if (dated[i - 1].end_date! >= dated[i].start_date!) add('calendar', 'conflict', `${dated[i - 1].name ?? 'A semester'} overlaps ${dated[i].name ?? 'the next semester'}. Which dates are correct?`)
      }
    }
  }

  if (!skip.has('cohorts')) {
    const c = d.cohorts
    if (!c) {
      add('cohorts', 'missing', 'Should I also create cohorts now? Tell me the levels (for example 100, 200, 300, 400) and the semester they are for, or say you want to skip cohorts.')
    } else {
      const session = cal?.session_name ?? c.session
      const termNames = c.terms ?? []
      const progs = c.programmes?.length ? c.programmes : prog.map((p) => p.name)
      const known = (cal?.terms ?? []).map((t) => t.name ?? '').filter(Boolean)
      if (!c.levels?.length) add('cohorts', 'missing', 'Which levels should the cohorts cover, for example 100, 200, 300 and 400?')
      if (!termNames.length) add('cohorts', 'missing', `Which semester should I create cohorts for?${known.length ? ` Your calendar has: ${known.join(', ')}.` : ''}`)
      if (!session) add('cohorts', 'missing', 'Which academic session are the cohorts for, for example 2026/2027?')
      if (!progs.length) add('cohorts', 'missing', 'Which programmes should the cohorts be created for?')
      if (known.length) for (const t of termNames) if (!known.some((k) => norm(k) === norm(t))) add('cohorts', 'conflict', `${t} is not one of the semesters in your calendar (${known.join(', ')}). Which semester is correct?`)
      const n = progs.length * (c.levels?.length ?? 0) * termNames.length
      if (n > 300) add('cohorts', 'conflict', `That would create ${n} cohorts, and the limit is 300 at a time. Please reduce the levels, semesters or programmes.`)
    }
  }
  return gaps
}

function genCohorts(d: UniDraft) {
  const c = d.cohorts
  if (!c || (d.skip ?? []).includes('cohorts')) return []
  const session = d.calendar?.session_name ?? c.session
  if (!session || !c.levels?.length || !c.terms?.length) return []
  const progs = c.programmes?.length ? c.programmes : (d.programmes ?? []).map((p) => p.name)
  const out: { name: string; programme: string; level: string; session: string; term: string }[] = []
  for (const pn of progs) {
    const match = (d.programmes ?? []).find((p) => norm(p.name) === norm(pn) || (p.code && norm(p.code) === norm(pn)))
    const label = match?.name ?? pn
    const ref = match?.code ?? match?.name ?? pn
    for (const lv of c.levels) {
      const lvl = /^\d+$/.test(lv.trim()) ? `${lv.trim()}L` : lv.trim()
      for (const term of c.terms) out.push({ name: `${lvl} ${label} - ${session} ${term}`, programme: ref, level: lv.trim(), session, term })
    }
  }
  return out
}

export function toUniPayloads(d: UniDraft): Partial<Record<UniStageKey, any>> {
  const out: Partial<Record<UniStageKey, any>> = {}
  const cp = campusPayload(d.campuses); if (cp) out.campuses = cp
  const skip = new Set(d.skip ?? [])
  const fac = d.faculties ?? []
  const dep = d.departments ?? []
  const prog = d.programmes ?? []
  if (!skip.has('structure') && (fac.length || dep.length || prog.length)) {
    out.structure = {
      faculties: fac.map((f) => clean({ name: f.name, code: f.code })),
      departments: dep.map((x) => clean({ faculty: x.faculty, name: x.name, code: x.code })),
      programmes: prog.map((p) => clean({ department: p.department, name: p.name, code: p.code, degree_type: p.degree_type, duration_years: p.duration_years, min_credit_units: p.min_credit_units })),
    }
  }
  if (!skip.has('calendar') && d.calendar?.session_name && d.calendar.terms?.length) {
    out.calendar = {
      session_name: d.calendar.session_name,
      set_current: d.calendar.set_current ?? true,
      expected_periods: d.calendar.expected_periods,
      terms: d.calendar.terms.map((t) => clean({ name: t.name, start_date: t.start_date, end_date: t.end_date })),
    }
  }
  const cohorts = genCohorts(d)
  if (cohorts.length) out.cohorts = { cohorts }
  return out
}
