import type { SiteContent } from '@/lib/site/types'
import { safeHttpsUrl } from '@/lib/site/types'

const HEX = /^#[0-9a-fA-F]{6}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const DEFAULT_ROLES = [
  { name: 'Bursar', description: 'Fee records and payment management', permissions: ['fees.view', 'fees.record_payment', 'fees.manage_structures'] },
  { name: 'Examination Officer', description: 'Exam and result management', permissions: ['results.view', 'results.review_completeness', 'results.generate_reports'] },
  { name: 'Attendance Officer', description: 'Attendance monitoring and follow-up', permissions: ['attendance.view', 'attendance.mark'] },
  { name: 'Registrar', description: 'Student admissions, records, and transfers', permissions: ['students.view', 'students.manage', 'students.admit', 'parents.view'] },
  { name: 'Academic Coordinator', description: 'Academic performance and curriculum monitoring', permissions: ['results.view', 'results.review_completeness', 'promotion.view', 'promotion.configure_rules'] },
]

export function subdomainCandidates(name: string): string[] {
  const base = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
  if (base.length < 3) return []
  const list = [base, `${base}-school`, `${base}-sch`, `${base}-edu`, `${base}-portal`, `${base}-1`, `${base}-2`]
  return [...new Set(list.map((s) => s.slice(0, 63).replace(/-+$/, '')))]
}

export function cleanProfilePatch(input: Record<string, unknown>) {
  const patch: Record<string, unknown> = {}
  const errors: string[] = []
  const str = (k: string) => String(input[k] ?? '').trim()
  const text = (k: string, max: number) => {
    const v = str(k)
    if (!v) return
    if (v.length > max) { errors.push(`${k} is too long.`); return }
    patch[k] = v
  }
  text('school_name', 150); text('motto', 200); text('address', 300); text('phone', 40)
  text('principal_name', 120); text('principal_title', 60)

  const email = str('email')
  if (email) { if (EMAIL.test(email)) patch.email = email; else errors.push('The email address looks invalid.') }

  let site = str('website')
  if (site) {
    if (!/^https?:\/\//i.test(site)) site = 'https://' + site
    try { new URL(site); patch.website = site } catch { errors.push('The website address looks invalid.') }
  }

  const year = str('established_year')
  if (year) {
    const n = Number(year)
    if (Number.isInteger(n) && n >= 1800 && n <= new Date().getFullYear()) patch.established_year = n
    else errors.push('The year established is not valid.')
  }

  const primary = str('primary_color'), secondary = str('secondary_color')
  if (primary || secondary) {
    if (HEX.test(primary) && HEX.test(secondary)) patch.colors = { primary, secondary }
    else errors.push('Both colours must be six-digit hex codes such as #1a56db.')
  }
  return { patch, errors }
}

export type OrgFacts = {
  name?: string | null; school_name?: string | null; motto?: string | null; address?: string | null
  phone?: string | null; email?: string | null; contact_phone?: string | null; contact_email?: string | null
  colors?: { primary?: string; secondary?: string } | null
}

const SOCIAL = ['facebook', 'instagram', 'x', 'youtube', 'whatsapp', 'linkedin'] as const

export function buildWebsiteDraft(
  existing: SiteContent | null | undefined,
  org: OrgFacts,
  extra: { welcomeBody?: string; welcomeAuthor?: string; welcomeRole?: string; social?: Record<string, string> },
) {
  const d: any = JSON.parse(JSON.stringify(existing ?? {}))
  const changes: string[] = []
  const blank = (v: unknown) => v === undefined || v === null || String(v).trim() === ''
  const put = (section: string, key: string, value: unknown) => {
    if (blank(value)) return
    d[section] = d[section] ?? {}
    if (blank(d[section][key])) { d[section][key] = value; changes.push(`${section}.${key}`) }
  }

  const name = (org.school_name || org.name || '').trim()
  const motto = (org.motto || '').trim()
  const address = (org.address || '').trim()

  put('identity', 'name', name)
  put('identity', 'motto', motto)
  put('identity', 'address', address)
  put('identity', 'phone', org.phone || org.contact_phone)
  put('identity', 'email', org.email || org.contact_email)

  if (org.colors?.primary && HEX.test(org.colors.primary) && blank(d.identity?.colors?.primary)) {
    d.identity = d.identity ?? {}
    d.identity.colors = { primary: org.colors.primary, secondary: org.colors.secondary && HEX.test(org.colors.secondary) ? org.colors.secondary : undefined }
    changes.push('identity.colors')
  }

  for (const k of SOCIAL) {
    const url = safeHttpsUrl(extra.social?.[k])
    if (!url) continue
    d.identity = d.identity ?? {}
    d.identity.social = d.identity.social ?? {}
    if (blank(d.identity.social[k])) { d.identity.social[k] = url; changes.push(`identity.social.${k}`) }
  }

  put('hero', 'headline', name)
  put('hero', 'subheadline', motto || (address ? `Located at ${address}` : ''))

  const body = (extra.welcomeBody ?? '').trim().slice(0, 2000)
  if (body) {
    put('welcome', 'title', name ? `Welcome to ${name}` : 'Welcome')
    put('welcome', 'body', body)
    put('welcome', 'author', (extra.welcomeAuthor ?? '').trim().slice(0, 120))
    put('welcome', 'role', (extra.welcomeRole ?? '').trim().slice(0, 120))
  }

  put('seo', 'title', name)
  put('seo', 'description', motto || (name ? `${name}${address ? ', ' + address : ''}` : ''))

  return { content: d as SiteContent, changes }
}