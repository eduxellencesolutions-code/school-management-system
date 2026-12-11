// Recognises notifications stored as plain English and rebuilds their i18n key + values.
const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
}

export function isoFromText(s: string): string | null {
  const m = s.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/)
  if (!m) return null
  const mon = MONTHS[m[2].slice(0, 3).toLowerCase()]
  return mon ? `${m[3]}-${mon}-${m[1].padStart(2, '0')}` : null
}

type Params = Record<string, string | number>
export type LegacyI18n = { key: string; params: Params }

const dateParam = (raw: string): Params => {
  const iso = isoFromText(raw)
  return iso ? { dateIso: iso } : { date: raw }
}

export function legacyI18n(body: string): LegacyI18n | null {
  let m = body.match(/^(.+) report was submitted for your approval by (.+)$/)
  if (m) return { key: 'notifications.reportSubmitted', params: { className: m[1], submitterName: m[2] } }

  m = body.match(/^(.+) report was approved by (.+) and is ready to lock$/)
  if (m) return { key: 'notifications.reportApproved', params: { className: m[1], approverName: m[2] } }

  m = body.match(/^You have been assigned the role of (.+)\.$/)
  if (m) return { key: 'notifications.roleAssigned', params: { roleName: m[1] } }

  m = body.match(/^Your subscription expires on (.+?)\.? Renew now to avoid any interruption to your account\.?$/)
  if (m) return { key: 'notifications.subscriptionExpiring', params: dateParam(m[1]) }

  m = body.match(/^You earned (.+) commission\. It enters a (\d+)-day holding period before becoming available for withdrawal\.$/)
  if (m) return { key: 'notifications.commissionEarned', params: { amount: m[1], days: m[2] } }

  m = body.match(/^(.+) has cleared its holding period and is now available for withdrawal\.$/)
  if (m) return { key: 'notifications.commissionAvailable', params: { amount: m[1] } }

  m = body.match(/^(.+) \(managed by (.+)\) expires (.+)$/)
  if (m) return { key: 'notifications.schoolExpiry', params: { school: m[1], rep: m[2], ...dateParam(m[3]) } }

  m = body.match(/^Your Founding 500 Premium access expires on (.+?)\. Choose a regular Eduxellence plan to continue using Premium features\.$/)
  if (m) return { key: 'notifications.founding500Expiry', params: dateParam(m[1]) }

  m = body.match(/^"(.+)" is now available in the Resource Centre\.$/)
  if (m) return { key: 'notifications.resourcePublished', params: { title: m[1] } }

  if (/^Your passport photo has been approved\. Your Representative account is now fully verified\.$/.test(body))
    return { key: 'notifications.passportApproved', params: {} }

  m = body.match(/^Your school is Founding School #(\d+) of 500\. You have full Premium access until (.+?) \(end of current term\)\.$/)
  if (m) return { key: 'notifications.founding500Welcome', params: { number: m[1], ...dateParam(m[2]) } }

  return null
}

// Params ending in "Iso" (e.g. dateIso) become a date formatted in the active language.
export function formatNotifParams(params: Record<string, any> | undefined, locale: string): Record<string, any> {
  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(params ?? {})) {
    if (k.endsWith('Iso') && typeof v === 'string') {
      const d = new Date(v.length <= 10 ? v + 'T00:00:00Z' : v)
      out[k.slice(0, -3)] = isNaN(d.getTime())
        ? v
        : new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' }).format(d)
    } else {
      out[k] = v
    }
  }
  return out
}