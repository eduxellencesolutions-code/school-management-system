import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'
import { requireMessagingAdmin } from '@/lib/messaging/access'
import { addContact, recordConsent, setContactActive, suppressContact, syncFromLearners } from './actions'

type SearchParams = Promise<{ q?: string; ok?: string; error?: string }>

function Badge({ tone, children }: { tone: 'green' | 'red' | 'amber' | 'gray'; children: ReactNode }) {
  const map = {
    green: 'bg-green-100 text-green-700',
    red: 'bg-red-100 text-red-700',
    amber: 'bg-amber-100 text-amber-700',
    gray: 'bg-surface-100 text-ink-faint',
  }
  return (
    <span className={`inline-block text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${map[tone]}`}>
      {children}
    </span>
  )
}

function consentBadge(status: string | undefined, t: (key: string) => string) {
  if (status === 'granted') return <Badge tone="green">{t('consentGranted')}</Badge>
  if (status === 'denied' || status === 'withdrawn') return <Badge tone="red">{status}</Badge>
  if (status) return <Badge tone="amber">{status}</Badge>
  return <Badge tone="gray">{t('consentNotAsked')}</Badge>
}

const input = 'border border-surface-200 rounded px-2 py-1.5 text-sm w-full bg-white'

export default async function ContactsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations('messagingContacts')
  const sp = await searchParams
  const { supabase } = await requireMessagingAdmin()
  const q = (sp.q ?? '').replace(/[^a-zA-Z0-9+ ]/g, '').trim().slice(0, 40)

  let query = supabase
    .from('contacts')
    .select('id, contact_type, display_name, first_name, phone_e164, source, is_active, created_at')
    .order('created_at', { ascending: false })
    .limit(200)
  if (q) query = query.or(`display_name.ilike.%${q}%,phone_e164.ilike.%${q}%`)
  const { data: contacts } = await query

  const rows: any[] = contacts ?? []
  const ids = rows.map((c) => c.id)

  const [consentRes, suppressedRes, totalRes, activeRes] = await Promise.all([
    ids.length
      ? supabase.from('contact_consent').select('contact_id, channel, purpose, status, created_at').in('contact_id', ids).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as any[] }),
    ids.length
      ? supabase.from('contact_suppression').select('contact_id, channel').in('contact_id', ids)
      : Promise.resolve({ data: [] as any[] }),
    supabase.from('contacts').select('*', { count: 'exact', head: true }),
    supabase.from('contacts').select('*', { count: 'exact', head: true }).eq('is_active', true),
  ])

  const latest = new Map<string, string>()
  for (const c of (consentRes.data ?? []) as any[]) {
    const key = `${c.contact_id}|${c.channel}|${c.purpose}`
    if (!latest.has(key)) latest.set(key, c.status)
  }
  const blocked = new Set<string>(((suppressedRes.data ?? []) as any[]).map((s) => `${s.contact_id}|${s.channel}`))

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">{t('title')}</h1>
          <p className="text-sm text-ink-muted mt-0.5">{t('subtitle')}</p>
        </div>
        <form action={syncFromLearners}>
          <button type="submit" className="btn-primary btn-sm btn">{t('importFromLearners')}</button>
        </form>
      </div>

      {sp.ok && <div className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sp.error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="card p-4"><p className="text-xs text-ink-faint">{t('statTotal')}</p><p className="text-2xl font-bold text-ink">{totalRes.count ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">{t('statActive')}</p><p className="text-2xl font-bold text-ink">{activeRes.count ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">{t('statBlocked')}</p><p className="text-2xl font-bold text-ink">{blocked.size}</p></div>
      </div>

      <details className="card">
        <summary className="card-header cursor-pointer text-sm font-semibold text-ink">{t('addContact')}</summary>
        <form action={addContact} className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div><label className="text-xs text-ink-muted">{t('fieldFirstName')}</label><input name="first_name" required maxLength={80} className={input} /></div>
          <div><label className="text-xs text-ink-muted">{t('fieldLastName')}</label><input name="last_name" maxLength={80} className={input} /></div>
          <div>
            <label className="text-xs text-ink-muted">{t('fieldType')}</label>
            <select name="contact_type" defaultValue="guardian" className={input}>
              <option value="guardian">{t('contactTypeGuardian')}</option>
              <option value="parent">{t('contactTypeParent')}</option>
              <option value="staff">{t('contactTypeStaff')}</option>
              <option value="student">{t('contactTypeStudent')}</option>
              <option value="alumni">{t('contactTypeAlumni')}</option>
              <option value="other">{t('contactTypeOther')}</option>
            </select>
          </div>
          <div><label className="text-xs text-ink-muted">{t('fieldPhone')}</label><input name="phone" required placeholder="08031234567" className={input} /></div>
          <button type="submit" className="btn-primary btn-sm btn">{t('saveContact')}</button>
        </form>
      </details>

      <form method="get" className="flex gap-2">
        <input name="q" defaultValue={q} placeholder={t('searchPlaceholder')} className={`${input} max-w-xs`} />
        <button type="submit" className="btn-secondary btn-sm btn">{t('search')}</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-faint border-b border-surface-200">
              <th className="p-3">{t('thName')}</th>
              <th className="p-3">{t('thPhone')}</th>
              <th className="p-3">{t('thType')}</th>
              <th className="p-3">{t('thSmsPromotions')}</th>
              <th className="p-3">{t('thWhatsAppPromotions')}</th>
              <th className="p-3">{t('thStatus')}</th>
              <th className="p-3">{t('thManage')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={7} className="p-6 text-center text-ink-faint">{t('empty')}</td></tr>
            )}
            {rows.map((c) => (
              <tr key={c.id} className="border-b border-surface-100 align-top">
                <td className="p-3 font-medium text-ink">{c.display_name || c.first_name}</td>
                <td className="p-3 font-mono text-xs">{c.phone_e164}</td>
                <td className="p-3 capitalize">{c.contact_type}</td>
                <td className="p-3">{consentBadge(latest.get(`${c.id}|sms|marketing`), t)}</td>
                <td className="p-3">{consentBadge(latest.get(`${c.id}|whatsapp|marketing`), t)}</td>
                <td className="p-3 space-x-1">
                  {!c.is_active && <Badge tone="gray">{t('badgeInactive')}</Badge>}
                  {blocked.has(`${c.id}|sms`) && <Badge tone="red">{t('badgeSmsBlocked')}</Badge>}
                  {blocked.has(`${c.id}|whatsapp`) && <Badge tone="red">{t('badgeWhatsAppBlocked')}</Badge>}
                  {c.is_active && !blocked.has(`${c.id}|sms`) && !blocked.has(`${c.id}|whatsapp`) && <Badge tone="green">{t('badgeActive')}</Badge>}
                </td>
                <td className="p-3">
                  <details className="text-xs">
                    <summary className="cursor-pointer text-brand-600">{t('manage')}</summary>
                    <div className="mt-2 space-y-3 min-w-[280px]">
                      <form action={recordConsent} className="space-y-1.5">
                        <input type="hidden" name="contact_id" value={c.id} />
                        <div className="flex gap-1.5">
                          <select name="channel" className={input}>
                            <option value="sms">{t('channelSms')}</option>
                            <option value="whatsapp">{t('channelWhatsApp')}</option>
                          </select>
                          <select name="purpose" defaultValue="marketing" className={input}>
                            <option value="marketing">{t('purposeMarketing')}</option>
                            <option value="general">{t('purposeGeneral')}</option>
                            <option value="academic">{t('purposeAcademic')}</option>
                            <option value="administrative">{t('purposeAdministrative')}</option>
                            <option value="fee_reminder">{t('purposeFeeReminder')}</option>
                            <option value="emergency">{t('purposeEmergency')}</option>
                          </select>
                          <select name="status" className={input}>
                            <option value="granted">{t('statusGranted')}</option>
                            <option value="withdrawn">{t('statusWithdrawn')}</option>
                            <option value="denied">{t('statusDenied')}</option>
                          </select>
                        </div>
                        <input name="notes" placeholder={t('notePlaceholder')} maxLength={300} className={input} />
                        <button type="submit" className="btn-secondary btn-sm btn">{t('recordConsent')}</button>
                      </form>
                      <form action={suppressContact} className="space-y-1.5 border-t border-surface-200 pt-2">
                        <input type="hidden" name="contact_id" value={c.id} />
                        <p className="text-ink-muted">{t('blockExplain')}</p>
                        <div className="flex gap-1.5">
                          <select name="channel" className={input}>
                            <option value="sms">{t('channelSms')}</option>
                            <option value="whatsapp">{t('channelWhatsApp')}</option>
                          </select>
                          <input name="reason" required minLength={3} maxLength={200} placeholder={t('reasonPlaceholder')} className={input} />
                        </div>
                        <button type="submit" className="btn-secondary btn-sm btn text-red-700">{t('block')}</button>
                      </form>
                      <form action={setContactActive} className="border-t border-surface-200 pt-2">
                        <input type="hidden" name="contact_id" value={c.id} />
                        <input type="hidden" name="active" value={c.is_active ? 'false' : 'true'} />
                        <button type="submit" className="btn-secondary btn-sm btn">{c.is_active ? t('deactivateContact') : t('reactivateContact')}</button>
                      </form>
                    </div>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-faint">{t('footerNote')}</p>
    </div>
  )
}