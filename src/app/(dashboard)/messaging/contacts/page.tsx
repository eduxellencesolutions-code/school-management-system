import type { ReactNode } from 'react'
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

function consentBadge(status: string | undefined) {
  if (status === 'granted') return <Badge tone="green">Granted</Badge>
  if (status === 'denied' || status === 'withdrawn') return <Badge tone="red">{status}</Badge>
  if (status) return <Badge tone="amber">{status}</Badge>
  return <Badge tone="gray">Not asked</Badge>
}

const input = 'border border-surface-200 rounded px-2 py-1.5 text-sm w-full bg-white'

export default async function ContactsPage({ searchParams }: { searchParams: SearchParams }) {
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
          <h1 className="text-xl font-bold text-ink">Contacts</h1>
          <p className="text-sm text-ink-muted mt-0.5">
            Parents and guardians your school can message. Messages go only to saved contacts.
          </p>
        </div>
        <form action={syncFromLearners}>
          <button type="submit" className="btn-primary btn-sm btn">Import from student records</button>
        </form>
      </div>

      {sp.ok && <div className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{sp.error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="card p-4"><p className="text-xs text-ink-faint">Total contacts</p><p className="text-2xl font-bold text-ink">{totalRes.count ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">Active</p><p className="text-2xl font-bold text-ink">{activeRes.count ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink-faint">Blocked (shown below)</p><p className="text-2xl font-bold text-ink">{blocked.size}</p></div>
      </div>

      <details className="card">
        <summary className="card-header cursor-pointer text-sm font-semibold text-ink">Add a contact</summary>
        <form action={addContact} className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div><label className="text-xs text-ink-muted">First name</label><input name="first_name" required maxLength={80} className={input} /></div>
          <div><label className="text-xs text-ink-muted">Last name</label><input name="last_name" maxLength={80} className={input} /></div>
          <div>
            <label className="text-xs text-ink-muted">Type</label>
            <select name="contact_type" defaultValue="guardian" className={input}>
              <option value="guardian">Guardian</option>
              <option value="parent">Parent</option>
              <option value="staff">Staff</option>
              <option value="student">Student</option>
              <option value="alumni">Alumni</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div><label className="text-xs text-ink-muted">Phone</label><input name="phone" required placeholder="08031234567" className={input} /></div>
          <button type="submit" className="btn-primary btn-sm btn">Save contact</button>
        </form>
      </details>

      <form method="get" className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search by name or phone" className={`${input} max-w-xs`} />
        <button type="submit" className="btn-secondary btn-sm btn">Search</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-faint border-b border-surface-200">
              <th className="p-3">Name</th>
              <th className="p-3">Phone</th>
              <th className="p-3">Type</th>
              <th className="p-3">SMS promotions</th>
              <th className="p-3">WhatsApp promotions</th>
              <th className="p-3">Status</th>
              <th className="p-3">Manage</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={7} className="p-6 text-center text-ink-faint">No contacts yet. Import from student records or add one above.</td></tr>
            )}
            {rows.map((c) => (
              <tr key={c.id} className="border-b border-surface-100 align-top">
                <td className="p-3 font-medium text-ink">{c.display_name || c.first_name}</td>
                <td className="p-3 font-mono text-xs">{c.phone_e164}</td>
                <td className="p-3 capitalize">{c.contact_type}</td>
                <td className="p-3">{consentBadge(latest.get(`${c.id}|sms|marketing`))}</td>
                <td className="p-3">{consentBadge(latest.get(`${c.id}|whatsapp|marketing`))}</td>
                <td className="p-3 space-x-1">
                  {!c.is_active && <Badge tone="gray">Inactive</Badge>}
                  {blocked.has(`${c.id}|sms`) && <Badge tone="red">SMS blocked</Badge>}
                  {blocked.has(`${c.id}|whatsapp`) && <Badge tone="red">WhatsApp blocked</Badge>}
                  {c.is_active && !blocked.has(`${c.id}|sms`) && !blocked.has(`${c.id}|whatsapp`) && <Badge tone="green">Active</Badge>}
                </td>
                <td className="p-3">
                  <details className="text-xs">
                    <summary className="cursor-pointer text-brand-600">Manage</summary>
                    <div className="mt-2 space-y-3 min-w-[280px]">
                      <form action={recordConsent} className="space-y-1.5">
                        <input type="hidden" name="contact_id" value={c.id} />
                        <div className="flex gap-1.5">
                          <select name="channel" className={input}><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select>
                          <select name="purpose" defaultValue="marketing" className={input}>
                            <option value="marketing">Promotions</option>
                            <option value="general">General</option>
                            <option value="academic">Academic</option>
                            <option value="administrative">Administrative</option>
                            <option value="fee_reminder">Fee reminders</option>
                            <option value="emergency">Emergency</option>
                          </select>
                          <select name="status" className={input}><option value="granted">Granted</option><option value="withdrawn">Withdrawn</option><option value="denied">Denied</option></select>
                        </div>
                        <input name="notes" placeholder="Note (optional)" maxLength={300} className={input} />
                        <button type="submit" className="btn-secondary btn-sm btn">Record consent</button>
                      </form>
                      <form action={suppressContact} className="space-y-1.5 border-t border-surface-200 pt-2">
                        <input type="hidden" name="contact_id" value={c.id} />
                        <p className="text-ink-muted">Block a channel permanently (opt-out). This cannot be undone.</p>
                        <div className="flex gap-1.5">
                          <select name="channel" className={input}><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select>
                          <input name="reason" required minLength={3} maxLength={200} placeholder="Reason" className={input} />
                        </div>
                        <button type="submit" className="btn-secondary btn-sm btn text-red-700">Block</button>
                      </form>
                      <form action={setContactActive} className="border-t border-surface-200 pt-2">
                        <input type="hidden" name="contact_id" value={c.id} />
                        <input type="hidden" name="active" value={c.is_active ? 'false' : 'true'} />
                        <button type="submit" className="btn-secondary btn-sm btn">{c.is_active ? 'Deactivate contact' : 'Reactivate contact'}</button>
                      </form>
                    </div>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-faint">
        Academic, administrative, fee-reminder and emergency messages can go to active contacts who have not opted out.
        Promotional and general messages are sent only when consent is granted.
      </p>
    </div>
  )
}
